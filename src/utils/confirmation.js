export async function confirmAction(text, options = {}) {
  const swal = window.Swal;
  if (!swal?.fire) return window.confirm(text);

  const result = await swal.fire({
    title: 'Are you sure?',
    text,
    icon: 'question',
    showCancelButton: true,
    confirmButtonColor: '#3085d6',
    cancelButtonColor: '#6c757d',
    confirmButtonText: 'Yes, Save',
    cancelButtonText: 'Cancel',
    ...options
  });
  return result.isConfirmed === true;
}

export function showLoadingAlert(title = 'Saving...', text = 'Please wait while your request is being processed.') {
  const swal = window.Swal;
  if (!swal?.fire) return () => {};

  void swal.fire({
    title,
    text,
    allowOutsideClick: false,
    allowEscapeKey: false,
    showConfirmButton: false,
    didOpen: () => swal.showLoading()
  });
  return () => swal.close();
}
