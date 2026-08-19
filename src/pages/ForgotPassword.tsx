import { useState, FormEvent, ChangeEvent, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import Button from '../components/common/Button.tsx';
import Input from '../components/common/Input.tsx';
import Label from '../components/common/Label.tsx';
import AuthError from '../components/auth/AuthError.tsx';

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [localError, setLocalError] = useState('');
  const [sent, setSent] = useState(false);

  const requestPasswordReset = useAuthStore(
    (state) => state.requestPasswordReset
  );
  const isLoading = useAuthStore((state) => state.isLoading);
  const clearError = useAuthStore((state) => state.clearError);

  useEffect(() => {
    document.title = 'Reset password · FastFix';
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError('');

    if (!email) {
      setLocalError('Email is required');
      return;
    }

    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (error) {
      setLocalError(
        error instanceof Error
          ? error.message
          : 'Could not send a reset email. Please try again.'
      );
    }
  };

  return (
    <div className='flex min-h-screen items-center justify-center bg-background px-4 py-12'>
      <div className='w-full max-w-md'>
        <h1 className='text-3xl font-bold text-foreground mb-2'>
          Reset your password
        </h1>
        <p className='text-muted-foreground mb-8'>
          Enter the email for your account and we will send a reset link.
        </p>

        {sent ? (
          <div className='space-y-6'>
            <div className='p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm'>
              If an account exists for <strong>{email}</strong>, a reset link
              is on its way. Check your inbox and spam folder.
            </div>
            <Link
              to='/login'
              className='text-primary font-medium hover:underline text-sm'
            >
              Back to sign in
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className='space-y-4'
            onChange={() => {
              setLocalError('');
              clearError();
            }}
          >
            {localError && <AuthError message={localError} />}
            <div className='space-y-2'>
              <Label htmlFor='email'>Email address</Label>
              <Input
                id='email'
                type='email'
                name='email'
                placeholder='you@company.com'
                value={email}
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setEmail(e.target.value)
                }
                autoComplete='email'
                required
                disabled={isLoading}
                className='h-11'
              />
            </div>
            <Button type='submit' disabled={isLoading} className='w-full h-11'>
              {isLoading ? 'Sending...' : 'Send reset link'}
            </Button>
            <div className='text-center text-sm text-muted-foreground'>
              <Link to='/login' className='text-primary font-medium hover:underline'>
                Back to sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default ForgotPassword;
