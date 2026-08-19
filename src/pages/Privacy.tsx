import { Link } from 'react-router-dom';

function Privacy() {
  return (
    <div className='min-h-screen bg-background px-4 py-12'>
      <article className='mx-auto max-w-2xl space-y-4 text-foreground'>
        <h1 className='text-3xl font-bold'>Privacy Policy</h1>
        <p className='text-muted-foreground text-sm'>Last updated: August 19, 2026</p>
        <p>
          FastFix stores your account email and optional username with
          Supabase Auth. Analysis results may be kept in your browser so you
          can resume work on this device.
        </p>
        <p>
          When you connect GitHub, we use the token you provide only to
          inspect and open pull requests on the repositories you select.
        </p>
        <p>
          URLs you submit are sent to our analysis backend (and, depending
          on configuration, PageSpeed Insights or a cloud browser) to
          generate scores and screenshots.
        </p>
        <Link to='/signup' className='text-primary font-medium hover:underline'>
          Back to sign up
        </Link>
      </article>
    </div>
  );
}

export default Privacy;
