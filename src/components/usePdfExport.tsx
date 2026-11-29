import { useState } from 'react'
import { useToast } from '~/components/Toast'
import { shareOrSave } from '~/lib/export'
import type { IsoDate } from '~/lib/finance'
import type { HouseholdData } from '~/lib/household'
import { lawyerSummary, reportFileName, supportHistoryReport } from '~/lib/reports'

/**
 * Builds a PDF on her device and opens the share sheet on a phone (or saves it elsewhere).
 * The PDF library loads only when she asks for a file.
 */
export function usePdfExport() {
  const toast = useToast()
  const [busy, setBusy] = useState<'summary' | 'support' | null>(null)
  async function run(kind: 'summary' | 'support', data: HouseholdData, today: IsoDate) {
    setBusy(kind)
    try {
      const { renderPdf } = await import('~/lib/pdf')
      const report = kind === 'summary' ? lawyerSummary(data, today) : supportHistoryReport(data, today)
      const bytes = await renderPdf(report)
      const result = await shareOrSave(reportFileName(kind, today), bytes as Uint8Array<ArrayBuffer>, 'application/pdf')
      if (result === 'saved') toast.show(kind === 'summary' ? 'Summary saved as a PDF' : 'Support history saved as a PDF')
    } catch {
      toast.show('Couldn’t make the PDF right now. Please try again.')
    }
    setBusy(null)
  }
  return { busy, run }
}
