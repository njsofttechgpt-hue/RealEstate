export default function RemoveNotificationModal() {
  return <div className="modal fade zoomIn" id="removeNotificationModal" tabIndex="-1" aria-labelledby="removeNotificationModalLabel" aria-hidden="true">
    <div className="modal-dialog modal-dialog-centered"><div className="modal-content">
      <div className="modal-header"><h5 className="modal-title" id="removeNotificationModalLabel">Are you sure?</h5><button type="button" className="btn-close" data-bs-dismiss="modal" aria-label="Close" /></div>
      <div className="modal-body text-center"><div className="mt-2"><i className="ri-delete-bin-line display-5 text-danger" /></div><h5 className="mt-4">Are you sure you want to remove this Notification?</h5></div>
      <div className="modal-footer"><button type="button" className="btn btn-light" data-bs-dismiss="modal">Close</button><button type="button" className="btn btn-danger" data-bs-dismiss="modal">Yes, Delete It!</button></div>
    </div></div>
  </div>;
}
