import { ShieldAlert } from 'lucide-react'

import { useNavigate } from 'react-router-dom'

import { useAuth } from '../context/AuthContext'


function AccessDenied() {

  const navigate = useNavigate()

  const { can, logout } = useAuth()


  const handleReturn = () => {

    if (can('dashboard')) {

      navigate('/dashboard')

    } else {

      logout()

      navigate('/login')

    }

  }


  return (

    <div className="access-denied-page">

      <div className="access-denied-card">

        <div className="access-denied-icon">

          <ShieldAlert size={48} />

        </div>

        <h1>403</h1>

        <h2>Access Denied</h2>

        <p>

          You do not have permission to access
          this module. Please contact your
          administrator.

        </p>

        <button
          className="primary-button"
          onClick={handleReturn}
        >

          {can('dashboard')
            ? 'Return to Dashboard'
            : 'Return to Login'}

        </button>

      </div>

    </div>

  )

}


export default AccessDenied