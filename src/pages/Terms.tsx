import { Link } from 'react-router-dom';

function Terms() {
  return (
    <div className='min-h-screen bg-background px-4 py-12'>
      <article className='mx-auto max-w-2xl space-y-4 text-foreground'>
        <h1 className='text-3xl font-bold'>Terms of Service</h1>
        <p className='text-muted-foreground text-sm'>Last updated: August 19, 2026</p>
        <p>
          FastFix is provided as-is for website accessibility and quality
          analysis. By creating an account you agree to use the service
          lawfully and only on sites you are authorized to test.
        </p>
        <p>
          Analysis results, AI suggestions, and generated pull requests are
          advisory. You are responsible for reviewing changes before they
          ship.
        </p>
        <p>
          We may suspend access that abuses the scanners, GitHub integration,
          or AI endpoints.
        </p>
        <Link to='/signup' className='text-primary font-medium hover:underline'>
          Back to sign up
        </Link>
      </article>
    </div>
  );
}

export default Terms;
