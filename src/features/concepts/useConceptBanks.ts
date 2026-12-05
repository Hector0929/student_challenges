// 一次載入「孩子年級的五科」加上「有進度的概念所在的題庫」。今日複習和家長的學習報表共用。

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CONCEPT_SUBJECTS, hasGradeContent, loadGradeConcepts } from './loadConcepts';
import { banksToLoad } from './reviewPicker';
import type { ConceptProgress } from './srs';
import { CONCEPT_GRADES, type Concept, type ConceptGrade } from './types';

/** 孩子還沒設定年級時，用最低一個有題目的年級 */
export const FALLBACK_GRADE: ConceptGrade = CONCEPT_GRADES.find((g) => CONCEPT_SUBJECTS.some((s) => hasGradeContent(s, g))) ?? 2;

export interface LoadedBanks {
    byId: Map<string, Concept>;
    /** 孩子年級的概念，依題庫順序 */
    gradeConcepts: Concept[];
}

export const useConceptBanks = (progress: ConceptProgress[], grade: ConceptGrade, enabled: boolean) => {
    const banks = useMemo(() => banksToLoad(progress, grade), [progress, grade]);
    const bankKey = banks.map((b) => `${b.subject}.${b.grade}`).sort().join(',');

    return useQuery({
        queryKey: ['concept_bank', 'set', grade, bankKey],
        enabled,
        staleTime: Infinity,
        queryFn: async (): Promise<LoadedBanks> => {
            const lists = await Promise.all(banks.map(async (b) => ({ ...b, concepts: await loadGradeConcepts(b.subject, b.grade) })));
            const byId = new Map<string, Concept>();
            lists.forEach((l) => l.concepts.forEach((c) => byId.set(c.id, c)));
            return { byId, gradeConcepts: lists.filter((l) => l.grade === grade).flatMap((l) => l.concepts) };
        },
    });
};
