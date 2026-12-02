import { useAuth } from '../../context/AuthContext';
import useFetch from '../../hooks/useFetch';
import { studentApi } from '../../services/endpoints';
import { AsyncView, PageHeader } from '../../components/ui';
import HealthRecordView from '../../components/HealthRecordView';

export default function MyHealthRecord() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => studentApi.healthRecord(user.studentId), [user.studentId]);
  return (
    <>
      <PageHeader title="My health record" subtitle="Everything your care team has recorded for you. Only you and your assigned doctor can see this." />
      <AsyncView loading={loading} error={error} onRetry={reload}>{data && <HealthRecordView record={data} />}</AsyncView>
    </>
  );
}
