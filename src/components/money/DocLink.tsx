import { Link } from '@tanstack/react-router'
import { useDocuments, type Doc } from '~/lib/documents'

type Key = 'child_cost_id' | 'support_receipt_id' | 'arrangement_id'

/** Her documents, for showing "1 document" next to the things they're about. */
export function useLinkedDocs() {
  const docs = useDocuments().data ?? []
  return (key: Key, id: string | null | undefined) => (id ? docs.filter((d: Doc) => d[key] === id) : [])
}

export function DocLink({ docs }: { docs: Doc[] }) {
  if (!docs.length) return null
  return (
    <Link to="/documents" className="ml-1.5 text-[13px] font-semibold text-sage" title={docs.map((d) => d.title).join(', ')}>
      {docs.length === 1 ? '1 document' : `${docs.length} documents`}
    </Link>
  )
}
