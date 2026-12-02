import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { doctorApi } from '../../services/endpoints';
import { AsyncView, PageHeader } from '../../components/ui';
import HealthRecordView, { StudentSummary } from '../../components/HealthRecordView';

export default function StudentHealthRecord() {
  const { studentId } = useParams();
  const { data, loading, error, reload } = useFetch(() => doctorApi.healthRecord(studentId), [studentId]);
  return (
    <>
      <Link to="/doctor/students" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline"><ArrowLeft className="h-4 w-4" /> Assigned students</Link>
      <PageHeader title="Student health record" actions={<Link to={`/doctor/students/${studentId}/add-record`} className="btn-primary"><Plus className="h-4 w-4" /> Add medical record</Link>} />
      <AsyncView loading={loading} error={error} onRetry={reload} deniedExtra={<Link to={`/doctor/emergency?student=${encodeURIComponent(studentId)}`} className="btn-secondary">Request emergency access</Link>}>
        {data && (<><StudentSummary student={data.student} /><HealthRecordView record={data} /></>)}
      </AsyncView>
    </>
  );
}
