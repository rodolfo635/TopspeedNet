let packagesCache = [];

function packageFormPayload() {
  return {
    package_name: document.getElementById('packageName').value.trim(),
    price: Number(document.getElementById('packagePrice').value),
    duration: document.getElementById('packageDuration').value.trim(),
    duration_hours: Number(document.getElementById('packageDurationHours').value),
    description: document.getElementById('packageDescription').value.trim(),
    is_featured: document.getElementById('packageFeatured').checked
  };
}

async function refreshPackages() {
  packagesCache = await adminFetch('/api/admin/packages');
  const tbody = document.getElementById('packagesBody');
  tbody.innerHTML = packagesCache
    .map(
      (pkg) => `
      <tr>
        <td>${pkg.id}</td>
        <td>${pkg.package_name}</td>
        <td>${money(pkg.price)}</td>
        <td>${pkg.duration}</td>
        <td>${pkg.duration_hours}</td>
        <td>${pkg.is_featured ? '<span class="feature">Featured</span>' : '-'}</td>
        <td>
          <button class="subtle" data-edit="${pkg.id}">Edit</button>
          <button class="warn" data-delete="${pkg.id}">Delete</button>
        </td>
      </tr>
    `
    )
    .join('');

  if (!packagesCache.length) {
    tbody.innerHTML = '<tr><td colspan="7">No packages found.</td></tr>';
  }
}

function fillEditForm(pkg) {
  document.getElementById('editId').value = pkg.id;
  document.getElementById('editName').value = pkg.package_name || '';
  document.getElementById('editPrice').value = pkg.price || 0;
  document.getElementById('editDuration').value = pkg.duration || '';
  document.getElementById('editHours').value = pkg.duration_hours || 24;
  document.getElementById('editDescription').value = pkg.description || '';
  document.getElementById('editFeatured').checked = !!pkg.is_featured;
}

function bindTableActions() {
  const tbody = document.getElementById('packagesBody');
  tbody.addEventListener('click', async (event) => {
    const editId = event.target.getAttribute('data-edit');
    const deleteId = event.target.getAttribute('data-delete');

    if (editId) {
      const pkg = packagesCache.find((item) => String(item.id) === String(editId));
      if (pkg) fillEditForm(pkg);
    }

    if (deleteId) {
      if (!confirm('Delete this package?')) return;
      try {
        await adminFetch(`/api/admin/packages/${deleteId}`, { method: 'DELETE' });
        await refreshPackages();
      } catch (err) {
        document.getElementById('packagesMsg').textContent = err.message;
      }
    }
  });
}

function bindForms() {
  const createForm = document.getElementById('createPackageForm');
  const editForm = document.getElementById('editPackageForm');

  createForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await adminFetch('/api/admin/packages', {
        method: 'POST',
        body: JSON.stringify(packageFormPayload())
      });
      createForm.reset();
      await refreshPackages();
      document.getElementById('packagesMsg').textContent = 'Package added.';
    } catch (err) {
      document.getElementById('packagesMsg').textContent = err.message;
    }
  });

  editForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = document.getElementById('editId').value;
    if (!id) return;

    const payload = {
      package_name: document.getElementById('editName').value.trim(),
      price: Number(document.getElementById('editPrice').value),
      duration: document.getElementById('editDuration').value.trim(),
      duration_hours: Number(document.getElementById('editHours').value),
      description: document.getElementById('editDescription').value.trim(),
      is_featured: document.getElementById('editFeatured').checked
    };

    try {
      await adminFetch(`/api/admin/packages/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      document.getElementById('packagesMsg').textContent = 'Package updated.';
      await refreshPackages();
    } catch (err) {
      document.getElementById('packagesMsg').textContent = err.message;
    }
  });
}

async function initPackagesPage() {
  mountSidebar('packages');
  bindTableActions();
  bindForms();
  await refreshPackages();
}

initPackagesPage();
