import { Link } from 'react-router-dom';
import useFetch from '../../hooks/useFetch';
import { prescriptionApi } from '../../services/endpoints';
import { AsyncView, PageHeader } from '../../components/ui';
import { PrescriptionTable } from '../../components/HealthRecordView';

export default function PrescriptionsPage({ role }) {
  const { data, loading, error, reload } = useFetch(() => prescriptionApi.list(), []);
  const isDoctor = role === 'doctor';
  return (
    <>
      <PageHeader
        title="Prescriptions"
        subtitle={isDoctor ? 'Prescriptions you have issued.' : 'Medication prescribed to you by your doctor.'}
        actions={isDoctor && <Link to="/doctor/students" className="btn-primary">Choose a student to prescribe</Link>}
      />
      <AsyncView loading={loading} error={error} onRetry={reload}>
        <PrescriptionTable prescriptions={data?.prescriptions || []} showStudent={isDoctor} />
      </AsyncView>
    </>
  );
}
