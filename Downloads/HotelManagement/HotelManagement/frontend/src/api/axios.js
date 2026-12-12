import axios from 'axios'

const apiUrl =
  import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:8000/api/'

const api = axios.create({
  baseURL: apiUrl,
  headers: {
    'Content-Type': 'application/json',
  },
})


// Attach JWT access token to requests

api.interceptors.request.use(
  (config) => {

    const token = localStorage.getItem('access_token')

    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }

    return config
  },

  (error) => Promise.reject(error)
)


// Automatically refresh expired access token

api.interceptors.response.use(
  (response) => response,

  async (error) => {

    const originalRequest = error.config

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('auth/login/') &&
      !originalRequest.url?.includes('auth/refresh/')
    ) {

      originalRequest._retry = true

      const refreshToken = localStorage.getItem('refresh_token')

      if (!refreshToken) {
        return Promise.reject(error)
      }

      try {

        const response = await axios.post(
          `${apiUrl}auth/refresh/`,
          {
            refresh: refreshToken,
          }
        )

        const newAccessToken = response.data.access

        localStorage.setItem(
          'access_token',
          newAccessToken
        )

        if (response.data.refresh) {
          localStorage.setItem(
            'refresh_token',
            response.data.refresh
          )
        }

        originalRequest.headers.Authorization =
          `Bearer ${newAccessToken}`

        return api(originalRequest)

      } catch (refreshError) {

        localStorage.removeItem('access_token')
        localStorage.removeItem('refresh_token')

        window.location.href = '/login'

        return Promise.reject(refreshError)

      }

    }

    return Promise.reject(error)

  }
)

export default api