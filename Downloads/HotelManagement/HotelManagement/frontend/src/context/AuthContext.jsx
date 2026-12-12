import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react'

import api from '../api/axios'

import { hasPermission } from '../utils/permissions'


const AuthContext = createContext(null)


export function AuthProvider({ children }) {

  const [user, setUser] = useState(null)

  const [loading, setLoading] = useState(true)


  // Logout

  const logout = () => {

    localStorage.removeItem('access_token')

    localStorage.removeItem('refresh_token')

    setUser(null)

  }


  // Fetch authenticated user profile

  const fetchProfile = async () => {

    const response = await api.get('auth/profile/')

    setUser(response.data)

    return response.data

  }


  // Restore existing login session

  useEffect(() => {

    const initializeAuth = async () => {

      const token = localStorage.getItem('access_token')

      if (!token) {

        setLoading(false)

        return

      }

      try {

        await fetchProfile()

      } catch (error) {

        logout()

      } finally {

        setLoading(false)

      }

    }

    initializeAuth()

  }, [])


  // Login

  const login = async (username, password) => {

    try {

      const response = await api.post(
        'auth/login/',
        {
          username,
          password,
        }
      )

      localStorage.setItem(
        'access_token',
        response.data.access
      )

      localStorage.setItem(
        'refresh_token',
        response.data.refresh
      )

      const profile = await fetchProfile()

      return profile

    } catch (error) {

      logout()

      throw error

    }

  }


  // Role-based permissions

  const role = user?.role || null

  const can = (permission) => {

    return hasPermission(role, permission)

  }


  return (

    <AuthContext.Provider
      value={{
        user,
        role,
        loading,
        login,
        logout,
        can,
        isAuthenticated: Boolean(user),
        isAdmin: role === 'Administrator',
      }}
    >

      {children}

    </AuthContext.Provider>

  )

}


export function useAuth() {

  return useContext(AuthContext)

}