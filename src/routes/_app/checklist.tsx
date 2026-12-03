import { createFileRoute, redirect } from '@tanstack/react-router'

/** The Action checklist now lives on Your path, as "Things to sort". */
export const Route = createFileRoute('/_app/checklist')({
  beforeLoad: () => {
    throw redirect({ to: '/path', hash: 'things', replace: true })
  },
})
