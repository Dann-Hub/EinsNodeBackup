// Metadata lives here because the page itself is a client component.
export const metadata = {
  title: 'Login',
  description: 'Sign in to the GESA-UENR member portal.',
  alternates: { canonical: '/login' },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
