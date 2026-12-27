import { Navigate } from "react-router";
import { useMeteorUserId } from "../hooks/useMeteorUser";

// /profile is a stable link to the current user's own profile page
const ProfileRedirector = () => {
  const userId = useMeteorUserId();
  return <Navigate to={`/users/${userId}`} replace />;
};

export default ProfileRedirector;
