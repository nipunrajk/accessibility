interface AuthErrorProps {
  message: string;
}

export default function AuthError({ message }: AuthErrorProps) {
  if (!message) {
    return null;
  }

  return (
    <div
      role='alert'
      className='mb-4 p-3 rounded-lg bg-destructive/15 border border-destructive/40 text-destructive text-sm'
    >
      {message}
    </div>
  );
}
