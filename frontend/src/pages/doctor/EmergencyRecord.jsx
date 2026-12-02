import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { doctorApi } from '../../services/endpoints';
import { AsyncView, PageHeader, fmtDateTime } from '../../components/ui';
import HealthRecordView, { StudentSummary } from '../../components/HealthRecordView';

export default function EmergencyRecord() {
  const { studentId } = useParams();
  const { data, loading, error, reload } = useFetch(() => doctorApi.emergencyRecord(studentId), [studentId]);
  return (
    <>
      <Link to="/doctor/emergency" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline"><ArrowLeft className="h-4 w-4" /> Emergency access</Link>
      <PageHeader title="Student health record (emergency access)" />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <div className="mb-6 flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <Clock className="h-5 w-5 shrink-0" />
              <div><b>Emergency access: read-only.</b> This view is recorded and expires at {fmtDateTime(data.emergency.expiresAt)}. You cannot add notes or prescriptions for this student.</div>
            </div>
            <StudentSummary student={data.student} />
            <HealthRecordView record={data} />
          </>
        )}
      </AsyncView>
    </>
  );
}
