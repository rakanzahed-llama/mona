import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '~/components/Toast'
import { Alert, Bar, Card, Head, Row, Stack } from '~/components/ui'
import { CHECKLIST, CHECKLIST_KEYS, checklistTip } from '~/lib/content'
import { getDemoChecklist } from '~/lib/demo'
import { useHousehold, useIsDemo, useUserId } from '~/lib/household'
import { getBrowserSupabase } from '~/lib/supabase/client'

export const Route = createFileRoute('/_app/checklist')({
  head: () => ({ meta: [{ title: 'Action checklist · Mona' }] }),
  component: Checklist,
})

function useChecklist() {
  const userId = useUserId()
  const demo = useIsDemo()
  const qc = useQueryClient()
  const toast = useToast()
  const key = ['checklist', userId]

  const query = useQuery({
    queryKey: key,
    queryFn: async (): Promise<string[]> => {
      if (demo) return [...getDemoChecklist()]
      const { data, error } = await getBrowserSupabase().from('checklist_progress').select('task_key')
      if (error) throw error
      return data.map((r) => r.task_key)
    },
  })

  const toggle = useMutation({
    // One tick at a time, in order, so a quick double tap can't get out of step.
    scope: { id: `checklist-${userId}` },
    mutationFn: async ({ task, done }: { task: string; done: boolean; before: string[] | undefined }) => {
      if (!CHECKLIST_KEYS.has(task)) throw new Error('Unknown task')
      if (demo) {
        if (done) getDemoChecklist().add(task)
        else getDemoChecklist().delete(task)
        return
      }
      const db = getBrowserSupabase()
      const res = done ? await db.from('checklist_progress').upsert({ task_key: task }, { onConflict: 'user_id,task_key', ignoreDuplicates: true }) : await db.from('checklist_progress').delete().eq('task_key', task)
      if (res.error) throw res.error
    },
    onError: (_e, vars) => {
      if (vars.before) qc.setQueryData(key, vars.before)
      toast.show('That didn’t save. Please try again.')
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })

  // The tick shows straight away (no flicker), then saves.
  function set(task: string, done: boolean) {
    void qc.cancelQueries({ queryKey: key })
    const before = qc.getQueryData<string[]>(key)
    qc.setQueryData<string[]>(key, (xs = []) => (done ? [...new Set([...xs, task])] : xs.filter((x) => x !== task)))
    toggle.mutate({ task, done, before })
  }

  return { done: new Set(query.data ?? []), loaded: query.isSuccess, error: query.isError, toggle: set }
}

function Checklist() {
  const { done, loaded, error, toggle } = useChecklist()
  const involvement = useHousehold().data?.profile.involvement ?? null
  const total = CHECKLIST_KEYS.size
  const n = [...done].filter((k) => CHECKLIST_KEYS.has(k)).length
  const tip = checklistTip(involvement)

  return (
    <>
      <Head title="Action checklist" sub={loaded ? `${n} of ${total} done. One step at a time is enough.` : 'One step at a time is enough.'} />
      <Stack>
        {tip && (
          <Alert tone="info">
            <p>{tip}</p>
          </Alert>
        )}
        {error && (
          <Alert>
            <p>We couldn’t load your progress. Please refresh.</p>
          </Alert>
        )}
        <Card aria-hidden="true">
          <Bar spent={n} limit={total} height={12} />
        </Card>
        {CHECKLIST.map((p) => {
          const d = p.tasks.filter((t) => done.has(t.key)).length
          return (
            <Card key={p.key}>
              <Row>
                <h2>{p.title}</h2>
                <span className="text-sm text-soft">
                  {d}/{p.tasks.length}
                </span>
              </Row>
              <p className="mt-1 mb-2 text-sm text-soft">{p.sub}</p>
              {p.tasks.map((t) => {
                const on = done.has(t.key)
                return (
                  <label key={t.key} className="flex cursor-pointer items-start gap-3 border-t border-line py-3 first-of-type:border-t-0">
                    <input type="checkbox" className="mt-0.5 size-[22px] flex-none accent-sage" checked={on} disabled={!loaded} onChange={(e) => toggle(t.key, e.target.checked)} />
                    <span className={on ? 'text-soft line-through' : ''}>{t.text}</span>
                  </label>
                )
              })}
            </Card>
          )
        })}
      </Stack>
    </>
  )
}
