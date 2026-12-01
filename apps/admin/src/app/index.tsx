import { Redirect } from 'expo-router';
import { useAdmin } from '../services';

export default function Index() {
  const { sessionStatus, signedIn } = useAdmin();
  if (sessionStatus === 'loading') return null;
  return <Redirect href={signedIn ? '/resumen' : '/ingresar'} />;
}
