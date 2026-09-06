"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/client";

import { hasActiveWork, type WorkflowTask } from "./workflow-nodes";

/** Workflow 数据层：加载 + 按需轮询（仅存在进行中工作时）+ 动作包装 */
export function useWorkflowTask(id: string) {
    const [task, setTask] = useState<WorkflowTask | null>(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const taskRef = useRef<WorkflowTask | null>(null);

    const load = useCallback(async () => {
        if (!id) return;
        try {
            const data = await api<WorkflowTask>(`/api/content-tasks/${id}`);
            taskRef.current = data;
            setTask(data);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "加载失败");
        }
    }, [id]);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        const timer = window.setInterval(() => {
            if (taskRef.current && hasActiveWork(taskRef.current)) void load();
        }, 10000);
        return () => window.clearInterval(timer);
    }, [load]);

    const act = useCallback(
        async (label: string, fn: () => Promise<unknown>) => {
            if (busy) return;
            setBusy(true);
            try {
                await fn();
                setNotice(label);
                setError("");
                await load();
            } catch (err) {
                setError(err instanceof Error ? err.message : "操作失败");
            } finally {
                setBusy(false);
            }
        },
        [busy, load],
    );

    return { task, error, notice, busy, act, load, setNotice, setError };
}
