import { useAuth } from '../../context/AuthContext';
import useFetch from '../../hooks/useFetch';
import { studentApi } from '../../services/endpoints';
import { AsyncView, PageHeader } from '../../components/ui';
import { VaccinationTable } from '../../components/HealthRecordView';

export default function Vaccinations() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch(() => studentApi.healthRecord(user.studentId), [user.studentId]);
  return (
    <>
      <PageHeader title="Vaccinations" subtitle="Doses recorded by your doctor and when the next one is due." />
      <AsyncView loading={loading} error={error} onRetry={reload}>{data && <VaccinationTable vaccinations={data.vaccinations} />}</AsyncView>
    </>
  );
}
