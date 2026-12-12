import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../context/AuthContext'


function ProtectedRoute({ children }) {

  const {
    isAuthenticated,
    loading,
  } = useAuth()


  if (loading) {

    return (

      <div className="loading-state">

        Loading application...

      </div>

    )

  }


  if (!isAuthenticated) {

    return <Navigate to="/login" replace />

  }


  return children || <Outlet />

}


export default ProtectedRoute