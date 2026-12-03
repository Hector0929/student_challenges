import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type { ExchangeRequest, ExchangeRequestWithChild } from '../types/database';
import { useUser } from '../contexts/UserContext';

/**
 * Fetch pending exchange requests for current family (for parent approval page)
 */
export const usePendingExchangeRequests = () => {
    const { user } = useUser();
    const familyId = user?.family_id;

    return useQuery({
        queryKey: ['exchange_requests', 'pending', familyId],
        queryFn: async () => {
            if (!familyId) return [];

            const { data, error } = await supabase
                .from('exchange_requests')
                // Use !child_id to disambiguate the profiles FK (there's also reviewed_by -> profiles)
                .select('*, profiles!child_id(*)')
                .eq('family_id', familyId)
                .eq('status', 'pending')
                .order('created_at', { ascending: false });

            if (error) {
                console.error('Error fetching pending exchange requests:', error);
                throw error;
            }

            return (data || []) as ExchangeRequestWithChild[];
        },
        enabled: !!familyId,
    });
};

/**
 * Fetch exchange request history for a child
 */
export const useChildExchangeHistory = (childId?: string) => {
    return useQuery({
        queryKey: ['exchange_requests', 'history', childId],
        queryFn: async () => {
            if (!childId) return [];

            const { data, error } = await supabase
                .from('exchange_requests')
                .select('*')
                .eq('child_id', childId)
                .order('created_at', { ascending: false })
                .limit(10);

            if (error) {
                console.error('Error fetching exchange history:', error);
                throw error;
            }

            return (data || []) as ExchangeRequest[];
        },
        enabled: !!childId,
    });
};

/**
 * Create a new exchange request (child action)
 */
export const useCreateExchangeRequest = () => {
    const queryClient = useQueryClient();
    const { user } = useUser();

    return useMutation({
        mutationFn: async (params: {
            starAmount: number;
            twdAmount: number;
            exchangeRate: number;
        }) => {
            if (!user?.id || !user?.family_id) {
                throw new Error('用戶資訊不完整');
            }

            const { data: currentBalance, error: balanceError } = await supabase
                .rpc('get_child_star_balance', { child_id: user.id });
            if (balanceError) {
                throw new Error('無法取得星幣餘額，請稍後再試');
            }
            if ((currentBalance ?? 0) < params.starAmount) {
                throw new Error(`星幣不足，目前剩 ${currentBalance ?? 0} ⭐，需要 ${params.starAmount} ⭐`);
            }

            const { data, error } = await supabase
                .from('exchange_requests')
                .insert({
                    child_id: user.id,
                    family_id: user.family_id,
                    star_amount: params.starAmount,
                    twd_amount: params.twdAmount,
                    exchange_rate: params.exchangeRate,
                    status: 'pending',
                })
                .select()
                .single();

            if (error) {
                console.error('Error creating exchange request:', error);
                throw error;
            }

            return data as ExchangeRequest;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ['exchange_requests'],
                refetchType: 'all',
            });
        },
    });
};

/**
 * Approve an exchange request (parent action)
 * This will also create a star_transaction to deduct stars
 * Optimized with optimistic updates for better INP
 */
export const useApproveExchangeRequest = () => {
    const queryClient = useQueryClient();
    const { user } = useUser();

    return useMutation({
        mutationFn: async (requestId: string) => {
            if (!user?.id) {
                throw new Error('未登入');
            }

            // 檢查餘額、改狀態、扣星幣都在伺服器上一次完成（supabase/secure_family_isolation.sql）
            const { error } = await supabase.rpc('approve_exchange_request', { p_request_id: requestId });
            if (error) {
                const msg = error.message || '';
                const short = msg.match(/not enough stars: (-?\d+) < (\d+)/);
                if (short) throw new Error(`孩子目前星幣不足（剩 ${short[1]} ⭐，需要 ${short[2]} ⭐），無法完成兌換`);
                if (msg.includes('already reviewed')) throw new Error('這筆申請已經審核過了');
                if (msg.includes('not found')) throw new Error('找不到此兌換申請');
                if (msg.includes('approve_exchange_request')) throw new Error('兌換審核還沒更新：請先在 Supabase 執行 supabase/secure_family_isolation.sql');
                throw new Error(msg || '審核失敗');
            }
            return { requestId };
        },
        // Optimistic update: remove from pending list immediately
        onMutate: async (requestId) => {
            await queryClient.cancelQueries({ queryKey: ['exchange_requests', 'pending'] });

            const previousData = queryClient.getQueryData(['exchange_requests', 'pending', user?.family_id]);

            queryClient.setQueryData(
                ['exchange_requests', 'pending', user?.family_id],
                (old: ExchangeRequestWithChild[] | undefined) =>
                    old?.filter(req => req.id !== requestId) ?? []
            );

            return { previousData };
        },
        onError: (_err, _requestId, context) => {
            if (context?.previousData) {
                queryClient.setQueryData(
                    ['exchange_requests', 'pending', user?.family_id],
                    context.previousData
                );
            }
        },
        onSettled: () => {
            // Targeted invalidation instead of refetchType: 'all'
            queryClient.invalidateQueries({ queryKey: ['exchange_requests', 'pending'] });
            queryClient.invalidateQueries({ queryKey: ['star_balance'] });
            queryClient.invalidateQueries({ queryKey: ['star_transactions'] });
        },
    });
};

/**
 * Reject an exchange request (parent action)
 * Optimized with optimistic updates for better INP
 */
export const useRejectExchangeRequest = () => {
    const queryClient = useQueryClient();
    const { user } = useUser();

    return useMutation({
        mutationFn: async (params: { requestId: string; reason?: string }) => {
            if (!user?.id) {
                throw new Error('未登入');
            }

            const { error } = await supabase.rpc('reject_exchange_request', {
                p_request_id: params.requestId,
                p_reason: params.reason ?? null,
            });

            if (error) {
                if ((error.message || '').includes('already reviewed')) throw new Error('這筆申請已經審核過了');
                throw error;
            }

            return { requestId: params.requestId };
        },
        // Optimistic update: remove from pending list immediately
        onMutate: async (params) => {
            // Cancel outgoing refetches
            await queryClient.cancelQueries({ queryKey: ['exchange_requests', 'pending'] });

            // Snapshot previous value
            const previousData = queryClient.getQueryData(['exchange_requests', 'pending', user?.family_id]);

            // Optimistically update: filter out the rejected request
            queryClient.setQueryData(
                ['exchange_requests', 'pending', user?.family_id],
                (old: ExchangeRequestWithChild[] | undefined) =>
                    old?.filter(req => req.id !== params.requestId) ?? []
            );

            return { previousData };
        },
        onError: (_err, _params, context) => {
            // Rollback on error
            if (context?.previousData) {
                queryClient.setQueryData(
                    ['exchange_requests', 'pending', user?.family_id],
                    context.previousData
                );
            }
        },
        onSettled: () => {
            // Refetch to ensure consistency (but UI already updated)
            queryClient.invalidateQueries({
                queryKey: ['exchange_requests', 'pending'],
            });
        },
    });
};
