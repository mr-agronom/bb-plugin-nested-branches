import { defineRpcContract } from '@get-bb/plugin-sdk';
import { z } from 'zod';
const repo = z.object({ path: z.string(), label: z.string(), current: z.string(), branches: z.array(z.string()) });
const target = z.discriminatedUnion('kind', [z.object({kind:z.literal('environment'), environmentId:z.string()}), z.object({kind:z.literal('checkout'), projectId:z.string(), hostId:z.string().nullable()})]);
export const worktreeInputs = z.object({ refs: z.record(z.string().min(1), z.string().min(1)).refine(v => Object.keys(v).length > 0, 'Выберите вложенные репозитории') });
export const hostContract = defineRpcContract({
  createWorktrees: { input: z.object({ key: z.string(), source: z.string(), branch: z.string(), refs: worktreeInputs.shape.refs }), output: z.object({ path: z.string() }) },
  removeWorktrees: { input: z.object({ key: z.string() }), output: z.object({ ok: z.literal(true) }) },
  list: { input: z.object({ root: z.string() }), output: z.object({ repos: z.array(repo) }) },
  switch: { input: z.object({ root: z.string(), path: z.string(), branch: z.string() }), output: z.object({ ok: z.literal(true) }) },
});
export const rpcContract = defineRpcContract({
  list: { input: z.object({ target }), output: z.object({ repos: z.array(repo) }) },
  switch: { input: z.object({ target, path: z.string(), branch: z.string() }), output: z.object({ ok: z.literal(true) }) },
});
export type Target = z.infer<typeof target>;
