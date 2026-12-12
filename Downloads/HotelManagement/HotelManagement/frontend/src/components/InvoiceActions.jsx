import { useState } from 'react'
import { Download, Printer, LoaderCircle } from 'lucide-react'

import api from '../api/axios'

import '../styles/invoice.css'


function InvoiceActions({
  bookingId,
  compact = false,
  onError,
}) {

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')


  const filename =
    `GrandStay_INV-${String(bookingId).padStart(6, '0')}.pdf`


  const reportError = (message) => {

    setError(message)

    if (onError) {
      onError(message)
    }

  }


  // Fetch PDF from Django

  const fetchInvoice = async () => {

    const response = await api.get(
      `bookings/${bookingId}/invoice/`,
      {
        responseType: 'blob',
      }
    )

    const contentType =
      response.headers['content-type'] || ''

    if (!contentType.includes('application/pdf')) {
      throw new Error('Invalid PDF response.')
    }

    return new Blob(
      [response.data],
      { type: 'application/pdf' }
    )

  }


  // Download invoice

  const downloadInvoice = async () => {

    if (loading) return

    setLoading(true)
    setError('')

    let url = null

    try {

      const pdf = await fetchInvoice()

      url = window.URL.createObjectURL(pdf)

      const link = document.createElement('a')

      link.href = url
      link.download = filename

      document.body.appendChild(link)

      link.click()
      link.remove()

    } catch (err) {

      console.error(err)

      reportError(
        'Unable to download invoice.'
      )

    } finally {

      if (url) {
        setTimeout(() => {
          window.URL.revokeObjectURL(url)
        }, 1000)
      }

      setLoading(false)

    }

  }


  // Open invoice for printing

  const printInvoice = async () => {

    if (loading) return

    setError('')

    const printWindow = window.open('', '_blank')

    if (!printWindow) {

      reportError(
        'Please allow browser pop-ups.'
      )

      return

    }

    printWindow.opener = null

    setLoading(true)

    let url = null

    try {

      printWindow.document.body.textContent =
        'Loading GrandStay invoice...'

      const pdf = await fetchInvoice()

      if (printWindow.closed) return

      url = window.URL.createObjectURL(pdf)

      printWindow.location.href = url

      const cleanup = setInterval(() => {

        if (printWindow.closed) {

          window.URL.revokeObjectURL(url)

          clearInterval(cleanup)

        }

      }, 1000)

    } catch (err) {

      console.error(err)

      printWindow.close()

      if (url) {
        window.URL.revokeObjectURL(url)
      }

      reportError(
        'Unable to open invoice for printing.'
      )

    } finally {

      setLoading(false)

    }

  }


  return (

    <div className="invoice-actions">

      <button
        type="button"
        className={
          compact
            ? 'invoice-icon-button'
            : 'invoice-download-button'
        }
        title="Download Invoice"
        aria-label="Download Invoice"
        disabled={loading}
        onClick={downloadInvoice}
      >

        {loading ? (

          <LoaderCircle
            size={17}
            className="invoice-spinner"
          />

        ) : (

          <Download size={17} />

        )}

        {!compact && 'Download Invoice'}

      </button>


      {!compact && (

        <button
          type="button"
          className="invoice-print-button"
          title="Print Invoice"
          disabled={loading}
          onClick={printInvoice}
        >

          <Printer size={17} />

          Print Invoice

        </button>

      )}


      {error && !onError && (

        <div
          className="invoice-error"
          role="alert"
        >
          {error}
        </div>

      )}

    </div>

  )

}

export default InvoiceActions