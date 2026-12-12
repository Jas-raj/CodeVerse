import { useEffect } from 'react'
import { X } from 'lucide-react'

function Modal({ title, children, onClose }) {

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener(
        'keydown',
        handleKeyDown
      )
    }
  }, [onClose])

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
    >

      <div
        className="modal-container"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >

        <div className="modal-header">

          <h2>{title}</h2>

          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={22} />
          </button>

        </div>

        <div className="modal-body">
          {children}
        </div>

      </div>

    </div>
  )
}

export default Modal