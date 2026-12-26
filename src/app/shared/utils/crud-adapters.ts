import { Observable } from 'rxjs';

import { ExportJobDispatch, ExportJobStatusResponse } from '@domain/models/export-job.model';
import { ExportButtonApi } from '@shared/components/export-button/export-button.component';

/** The service and the list must agree on the export filter type. */
interface ExportCapable<TFilters> {
  startExport(filters?: TFilters): Observable<ExportJobDispatch | undefined>;
  exportStatus(jobId: string): Observable<ExportJobStatusResponse | undefined>;
  downloadExport(jobId: string): Observable<Blob>;
}

/** Read the current filters when the user starts an export. */
export function exportButtonApi<TFilters>(
  service: ExportCapable<TFilters>,
  filters: () => TFilters,
): ExportButtonApi {
  return {
    start: () => service.startExport(filters()),
    status: (jobId) => service.exportStatus(jobId),
    download: (jobId) => service.downloadExport(jobId),
  };
}
