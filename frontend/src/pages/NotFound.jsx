import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="text-5xl font-extrabold text-teal-700">404</div>
      <h1 className="mt-3 text-xl font-bold">This page does not exist</h1>
      <p className="mt-1 text-sm text-slate-500">The link may be broken or the page may have moved.</p>
      <Link to="/" className="btn-primary mt-6">Go to the home page</Link>
    </div>
  );
}
