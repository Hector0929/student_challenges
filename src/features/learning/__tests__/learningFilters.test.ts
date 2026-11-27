import { describe, expect, it } from 'vitest';
import { LEARNING_ITEMS } from '../config/learningItems';
import { LEARNING_STAGE_MAP } from '../config/learningStages';
import { LEARNING_SUBJECT_MAP } from '../config/learningSubjects';
import type { LearningItem } from '../types/learning';
import {
    getManageableLearningItems,
    getVisibleLearningItems,
    groupLearningItemsByStage,
    groupLearningItemsBySubject,
    isLearningItemDisabled,
} from '../utils/learningFilters';

const visibleStatuses = ['active', 'planned'] as const;

// 目前設定裡沒有「規劃中」的項目，用一個假的來測試狀態篩選，免得單元上線後測試就失效
const PLANNED_ITEM: LearningItem = {
    ...LEARNING_ITEMS.find((item) => item.id === 'fractions')!,
    id: 'planned_unit',
    status: 'planned',
};
const ITEMS_WITH_PLANNED = [...LEARNING_ITEMS, PLANNED_ITEM];

describe('learningFilters', () => {
    it('filters out disabled active learning items', () => {
        const visibleItems = getVisibleLearningItems(LEARNING_ITEMS, ['sentence']);

        expect(visibleItems.some((item) => item.id === 'sentence')).toBe(false);
        expect(visibleItems.some((item) => item.id === 'english_harbour')).toBe(true);
        // 已併入英文書港的舊項目不再顯示
        expect(visibleItems.some((item) => item.id === 'spelling')).toBe(false);
    });

    it('hides planned items by default', () => {
        const visibleItems = getVisibleLearningItems(ITEMS_WITH_PLANNED, []);

        expect(visibleItems.some((item) => item.id === 'planned_unit')).toBe(false);
        expect(visibleItems.some((item) => item.id === 'fractions')).toBe(true);
        expect(visibleItems.some((item) => item.id === 'linear_equation')).toBe(true);
        expect(visibleItems.every((item) => item.status === 'active')).toBe(true);
    });

    it('includes planned items when explicitly requested', () => {
        const visibleItems = getVisibleLearningItems(ITEMS_WITH_PLANNED, [], [...visibleStatuses]);

        expect(visibleItems.some((item) => item.id === 'planned_unit')).toBe(true);
        expect(visibleItems.some((item) => item.id === 'fractions')).toBe(true);
    });

    it('orders manageable items by subject, stage, then item order', () => {
        const manageableItems = getManageableLearningItems(LEARNING_ITEMS, [...visibleStatuses]);
        const sortKey = (item: LearningItem) => [
            LEARNING_SUBJECT_MAP[item.subjectId].order,
            LEARNING_STAGE_MAP[item.stageId].order,
            item.order,
        ];

        expect(manageableItems[0].id).toBe('english_harbour');
        for (let i = 1; i < manageableItems.length; i++) {
            const [prev, curr] = [sortKey(manageableItems[i - 1]), sortKey(manageableItems[i])];
            const cmp = prev[0] - curr[0] || prev[1] - curr[1] || prev[2] - curr[2];
            expect(cmp, `${manageableItems[i - 1].id} should come before ${manageableItems[i].id}`).toBeLessThanOrEqual(0);
        }
    });

    it('groups items by subject in configured order', () => {
        const visibleItems = getVisibleLearningItems(LEARNING_ITEMS, [], [...visibleStatuses]);
        const subjectGroups = groupLearningItemsBySubject(visibleItems);

        expect(subjectGroups.map((group) => group.subject.id)).toEqual(['english', 'chinese', 'math', 'science', 'social']);
        expect(subjectGroups[2].items.some((item) => item.id === 'multiplication')).toBe(true);
    });

    it('groups math items by stage in configured order', () => {
        const mathItems = getVisibleLearningItems(LEARNING_ITEMS, [], [...visibleStatuses])
            .filter((item) => item.subjectId === 'math');
        const stageGroups = groupLearningItemsByStage(mathItems);

        expect(stageGroups.map((group) => group.stage.id)).toEqual(['general', 'elementary', 'junior_high']);
        expect(stageGroups[0].items.some((item) => item.id === 'othello')).toBe(true);
        expect(stageGroups[1].items.some((item) => item.id === 'fractions')).toBe(true);
        expect(stageGroups[2].items.some((item) => item.id === 'linear_equation')).toBe(true);
    });

    it('uses legacy disabled key when checking item visibility', () => {
        const item = LEARNING_ITEMS.find((entry) => entry.id === 'multiplication');

        expect(item).toBeDefined();
        expect(isLearningItemDisabled(item!, ['multiplication'])).toBe(true);
    });
});
