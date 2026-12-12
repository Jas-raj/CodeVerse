import { UserRound } from 'lucide-react'

import { useAuth } from '../context/AuthContext'


function Navbar() {

  const { user, role } = useAuth()


  return (

    <header className="navbar">

      <div className="navbar-title">

        <h3>Hotel Management</h3>

        <p>Administration Portal</p>

      </div>


      <div className="navbar-user">

        <div className="navbar-avatar">

          <UserRound size={22} />

        </div>


        <div className="navbar-user-info">

          <strong>

            {user?.username}

          </strong>

          <span>

            {role || 'Unassigned'}

          </span>

        </div>

      </div>

    </header>

  )

}


export default Navbar