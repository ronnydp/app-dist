import { useAuth } from '@/contexts/AuthContext';
import { Redirect } from 'expo-router';

export default function IndexScreen() {
  const {session, isLoading, isUserDisabled} = useAuth()

  if(isLoading){
    return null;
  }

  if(isUserDisabled){
    return <Redirect href='/disabled-account' />;
  }

  if(!session){
    return <Redirect href='/login' />;
  }

  return <Redirect href='/(tabs)/order' />;
}