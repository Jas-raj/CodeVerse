function ModulePage({ title, description }) {
  return (
    <div>

      <div className="page-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>

      <div className="dashboard-panel">
        <h3>{title} Management</h3>

        <p className="empty-state">
          This module will be implemented in Phase 4C.
        </p>
      </div>

    </div>
  )
}

export default ModulePage