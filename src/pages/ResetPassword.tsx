import { useEffect, useState, FormEvent, ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../stores/authStore';
import Button from '../components/common/Button.tsx';
import Input from '../components/common/Input.tsx';
import Label from '../components/common/Label.tsx';

function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [updated, setUpdated] = useState(false);

  const navigate = useNavigate();
  const updatePassword = useAuthStore((state) => state.updatePassword);
  const isLoading = useAuthStore((state) => state.isLoading);
  const clearError = useAuthStore((state) => state.clearError);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active) {
        setReady(!!session);
        setChecking(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) {
        setReady(true);
        setChecking(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError('');

    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters long');
      return;
    }

    if (password !== confirmPassword) {
      setLocalError('Passwords do not match');
      return;
    }

    try {
      await updatePassword(password);
      setUpdated(true);
      setTimeout(() => navigate('/analyzer', { replace: true }), 1500);
    } catch (error) {
      setLocalError(
        error instanceof Error
          ? error.message
          : 'Could not update your password. Please try again.'
      );
    }
  };

  if (checking) {
    return (
      <div className='flex min-h-screen items-center justify-center bg-background'>
        <p className='text-muted-foreground'>Verifying reset link...</p>
      </div>
    );
  }

  return (
    <div className='flex min-h-screen items-center justify-center bg-background px-4 py-12'>
      <div className='w-full max-w-md'>
        <h1 className='text-3xl font-bold text-foreground mb-2'>
          Choose a new password
        </h1>

        {!ready ? (
          <div className='space-y-4'>
            <p className='text-muted-foreground'>
              This reset link is invalid or has expired. Request a new one and
              try again.
            </p>
            <Link
              to='/forgot-password'
              className='text-primary font-medium hover:underline text-sm'
            >
              Request a new reset link
            </Link>
          </div>
        ) : updated ? (
          <div className='p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm'>
            Password updated. Redirecting you to the analyzer...
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className='space-y-4 mt-6'
            onChange={() => {
              setLocalError('');
              clearError();
            }}
          >
            {localError && (
              <div className='p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-sm'>
                {localError}
              </div>
            )}
            <div className='space-y-2'>
              <Label htmlFor='password'>New password</Label>
              <div className='password-input-container'>
                <Input
                  id='password'
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setPassword(e.target.value)
                  }
                  required
                  disabled={isLoading}
                  className='h-11'
                />
                <button
                  type='button'
                  className='password-toggle'
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
            <div className='space-y-2'>
              <Label htmlFor='confirmPassword'>Confirm new password</Label>
              <Input
                id='confirmPassword'
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setConfirmPassword(e.target.value)
                }
                required
                disabled={isLoading}
                className='h-11'
              />
            </div>
            <Button type='submit' disabled={isLoading} className='w-full h-11'>
              {isLoading ? 'Updating...' : 'Update password'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

export default ResetPassword;
