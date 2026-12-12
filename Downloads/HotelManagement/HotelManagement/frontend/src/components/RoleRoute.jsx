import { Navigate } from 'react-router-dom'

import { useAuth } from '../context/AuthContext'


function RoleRoute({ permission, children }) {

  const {
    can,
    loading,
    isAuthenticated,
  } = useAuth()


  if (loading) {

    return (

      <div className="loading-state">

        Checking permissions...

      </div>

    )

  }


  if (!isAuthenticated) {

    return <Navigate to="/login" replace />

  }


  if (!can(permission)) {

    return <Navigate to="/access-denied" replace />

  }


  return children

}


export default RoleRoute