import { useState, FormEvent, ChangeEvent, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useAnalysisContext } from '../contexts/AnalysisContext';
import { useAuthCallbackError } from '../hooks/useAuthCallbackError.js';
import Button from '../components/common/Button.tsx';
import Input from '../components/common/Input.tsx';
import Label from '../components/common/Label.tsx';
import Badge from '../components/common/Badge.tsx';
import OAuthButtons from '../components/auth/OAuthButtons.tsx';
import AuthError from '../components/auth/AuthError.tsx';

// Icons - using simple SVG icons inline
const ZapIcon = () => (
  <svg
    className='h-6 w-6'
    fill='none'
    viewBox='0 0 24 24'
    stroke='currentColor'
  >
    <path
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth={2}
      d='M13 10V3L4 14h7v7l9-11h-7z'
    />
  </svg>
);

const EyeIcon = () => (
  <svg
    className='h-6 w-6'
    fill='none'
    viewBox='0 0 24 24'
    stroke='currentColor'
  >
    <path
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth={2}
      d='M15 12a3 3 0 11-6 0 3 3 0 016 0z'
    />
    <path
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth={2}
      d='M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z'
    />
  </svg>
);

const EyeOffIcon = () => (
  <svg
    className='h-6 w-6'
    fill='none'
    viewBox='0 0 24 24'
    stroke='currentColor'
  >
    <path
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth={2}
      d='M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M3 3l18 18'
    />
  </svg>
);

const TrendingUpIcon = () => (
  <svg
    className='h-6 w-6'
    fill='none'
    viewBox='0 0 24 24'
    stroke='currentColor'
  >
    <path
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth={2}
      d='M13 7h8m0 0v8m0-8l-8 8-4-4-6 6'
    />
  </svg>
);

const CheckCircleIcon = () => (
  <svg
    className='h-6 w-6'
    fill='none'
    viewBox='0 0 24 24'
    stroke='currentColor'
  >
    <path
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth={2}
      d='M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z'
    />
  </svg>
);

const ShieldIcon = () => (
  <svg
    className='h-4 w-4'
    fill='none'
    viewBox='0 0 24 24'
    stroke='currentColor'
  >
    <path
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth={2}
      d='M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z'
    />
  </svg>
);

function Login() {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuthStore((state) => state.login);
  const isLoading = useAuthStore((state) => state.isLoading);
  const clearError = useAuthStore((state) => state.clearError);
  const { clearAllAnalysisData } = useAnalysisContext();

  useEffect(() => {
    document.title = 'Sign in · FastFix';
  }, []);

  useAuthCallbackError(setLocalError);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prevState) => ({
      ...prevState,
      [name]: value,
    }));
    setLocalError('');
    clearError();
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError('');

    if (!formData.email || !formData.password) {
      setLocalError('All fields are required');
      return;
    }

    try {
      await login(formData);

      clearAllAnalysisData();
      sessionStorage.setItem('freshLogin', 'true');
      navigate(location.state?.from?.pathname ?? '/analyzer', { replace: true });
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : 'Login failed. Please try again.'
      );
    }
  };

  const displayError = localError;

  const features = [
    {
      icon: EyeIcon,
      title: 'Accessibility Checker',
      description: 'WCAG 2.1 compliance analysis with automated fixes',
    },
    {
      icon: TrendingUpIcon,
      title: 'Performance Optimization',
      description: 'Core Web Vitals monitoring and improvement suggestions',
    },
    {
      icon: CheckCircleIcon,
      title: 'SEO Analysis',
      description: 'Search ranking insights and meta tag optimization',
    },
  ];

  return (
    <div className='flex min-h-screen bg-background'>
      {/* Left Panel - Features */}
      <div className='hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary/10 via-accent/5 to-background p-12 flex-col justify-between'>
        <div>
          {/* Logo */}
          <div className='flex items-center gap-2 mb-12'>
            <div className='flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground'>
              <ZapIcon />
            </div>
            <span className='text-xl font-bold text-foreground'>FastFix</span>
          </div>

          {/* Main Content */}
          <div className='space-y-8 max-w-md'>
            <div>
              <p className='text-4xl font-bold text-foreground text-balance mb-4'>
                AI-Powered Website Optimization
              </p>
              <p className='text-lg text-muted-foreground text-balance'>
                Diagnose, optimize, and fix your website's accessibility,
                performance, and search rankings automatically.
              </p>
            </div>

            {/* Features List */}
            <div className='space-y-4'>
              {features.map((feature) => (
                <div key={feature.title} className='flex gap-3 items-start'>
                  <div className='flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10'>
                    <feature.icon />
                  </div>
                  <div>
                    <h3 className='font-semibold text-foreground mb-1'>
                      {feature.title}
                    </h3>
                    <p className='text-sm text-muted-foreground'>
                      {feature.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Badges */}
        <div className='flex items-center gap-6 text-sm text-muted-foreground'>
          <div className='flex items-center gap-2'>
            <ShieldIcon />
            <span>SOC 2 Certified</span>
          </div>
          <div className='flex items-center gap-2'>
            <CheckCircleIcon />
            <span>99.9% Uptime</span>
          </div>
        </div>
      </div>

      {/* Right Panel - Login Form */}
      <div className='flex flex-1 items-center justify-center px-4 py-12'>
        <div className='w-full max-w-md'>
          {/* Mobile Logo */}
          <div className='lg:hidden mb-8 text-center'>
            <div className='mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground'>
              <ZapIcon />
            </div>
            <span className='text-xl font-bold text-foreground'>FastFix</span>
          </div>

          {/* Header */}
          <div className='mb-8'>
            <h1 className='text-3xl font-bold text-foreground mb-2'>
              Welcome back
            </h1>
            <p className='text-muted-foreground'>
              Enter your credentials to access your dashboard
            </p>
          </div>

          {/* Error Message */}
          <AuthError message={displayError} />

          {/* Login Form */}
          <form onSubmit={handleSubmit} className='space-y-4'>
            <div className='space-y-2'>
              <Label htmlFor='email'>Email address</Label>
              <Input
                id='email'
                type='email'
                placeholder='you@company.com'
                name='email'
                value={formData.email}
                onChange={handleChange}
                required
                disabled={isLoading}
                autoComplete='email'
                autoCapitalize='none'
                autoCorrect='off'
                spellCheck={false}
                aria-invalid={Boolean(displayError)}
                className='h-11'
              />
            </div>

            <div className='space-y-2'>
              <div className='flex items-center justify-between'>
                <Label htmlFor='password'>Password</Label>
                <Link
                  to='/forgot-password'
                  className='text-sm text-primary hover:underline'
                >
                  Forgot password?
                </Link>
              </div>
              <div className='password-input-container'>
                <Input
                  id='password'
                  type={showPassword ? 'text' : 'password'}
                  name='password'
                  value={formData.password}
                  onChange={handleChange}
                  required
                  disabled={isLoading}
                  autoComplete='current-password'
                  aria-invalid={Boolean(displayError)}
                  className='h-11'
                />
                <button
                  type='button'
                  className='password-toggle'
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </div>

            <Button type='submit' disabled={isLoading} className='w-full h-11'>
              {isLoading ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          {/* Divider */}
          <div className='relative my-6'>
            <div className='absolute inset-0 flex items-center'>
              <div className='w-full border-t' />
            </div>
            <div className='relative flex justify-center text-xs uppercase'>
              <span className='bg-background px-2 text-muted-foreground'>
                Or continue with
              </span>
            </div>
          </div>

          <OAuthButtons
            disabled={isLoading}
            onError={(message) => setLocalError(message)}
          />

          {/* Sign Up Link */}
          <div className='mt-6 text-center text-sm text-muted-foreground'>
            Don't have an account?{' '}
            <Link to='/signup' className='text-primary font-medium hover:underline'>
              Create account
            </Link>
          </div>

          {/* Trusted By Section */}
          <div className='mt-8 pt-6 border-t'>
            <p className='text-xs text-muted-foreground text-center mb-3'>
              Trusted by over 10,000+ developers
            </p>
            <div className='flex justify-center items-center gap-6 opacity-50'>
              <Badge variant='outline' className='font-normal'>
                Vercel
              </Badge>
              <Badge variant='outline' className='font-normal'>
                GitHub
              </Badge>
              <Badge variant='outline' className='font-normal'>
                Linear
              </Badge>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;
