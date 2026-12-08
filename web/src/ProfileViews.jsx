import React, { useEffect, useRef, useState } from 'react';
import { PasswordStrengthChecklist } from './UiPatterns';
import {
  clearBiometricUnlock,
  disableAppLock,
  enablePinLock,
  isBiometricSupported,
  readAppLockConfig,
  registerBiometricUnlock,
} from './appLock';
import {
  AppIcon,
  ImageCropModal,
  RoleBadge,
  SwipeModalBackdrop,
  ThemeSegmentedControl,
  formatRecordValue,
  useThemePreference,
} from './shared';

function ProfilePageImpl({ user, onSave, saving, onLogout }) {
  const [editing, setEditing] = useState(false);
  const [showFullPhoto, setShowFullPhoto] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(user?.profile_picture || '');
  const [photoFile, setPhotoFile] = useState(null);
  const [cropSource, setCropSource] = useState('');
  const [clearPicture, setClearPicture] = useState(false);
  const [name, setName] = useState(user?.display_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [mobile, setMobile] = useState(user?.mobile || '');
  const [profileError, setProfileError] = useState('');
  const videoRef = useRef(null);
  const cameraStream = useRef(null);
  const galleryInput = useRef(null);
  const cameraInput = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  useEffect(() => {
    setPhotoPreview(user?.profile_picture || '');
    setPhotoFile(null);
    setCropSource('');
    setClearPicture(false);
    setName(user?.display_name || '');
    setEmail(user?.email || '');
    setMobile(user?.mobile || '');
    setProfileError('');
  }, [user?.id, user?.display_name, user?.email, user?.mobile, user?.profile_picture]);
  function choosePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCropSource(String(reader.result || ''));
    reader.readAsDataURL(file);
  }
  function stopCamera() {
    cameraStream.current?.getTracks().forEach(track => track.stop());
    cameraStream.current = null;
    setCameraOpen(false);
  }
  async function openCamera() {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      if (cameraInput.current) {
        cameraInput.current.click();
        return;
      }
      setCameraError('Camera live preview requires a secure page (HTTPS or localhost). Tap below to take a photo directly with your device camera.');
      setCameraOpen(true);
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!devices.some(device => device.kind === 'videoinput')) {
        setCameraError('No camera is available on this device. Connect or enable a camera, then try again.');
        setCameraOpen(true);
        return;
      }
      cameraStream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      setCameraOpen(true);
    } catch (error) {
      const message = error?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access for this site in your browser settings, then try again.' : error?.name === 'NotFoundError' ? 'No camera is available on this device. Connect or enable a camera, then try again.' : error?.name === 'NotReadableError' ? 'A camera is available but cannot be opened. Close other apps using the camera and try again.' : `Could not open the camera. ${error?.message || 'Check browser camera permissions.'}`;
      setCameraError(message);
      setCameraOpen(true);
    }
  }
  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !cameraStream.current) return;
    videoRef.current.srcObject = cameraStream.current;
    videoRef.current.play().catch(() => {});
  }, [cameraOpen]);
  useEffect(() => () => cameraStream.current?.getTracks().forEach(track => track.stop()), []);
  function captureCameraPhoto() {
    const video = videoRef.current;
    if (!video?.videoWidth || !video.videoHeight) {
      setCameraError('The camera is still starting. Wait a moment and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) {
        setCameraError('Could not capture the camera image. Please try again.');
        return;
      }
      const file = new File([blob], 'camera-photo.jpg', { type: 'image/jpeg' });
      const reader = new FileReader();
      reader.onload = () => {
        setCropSource(String(reader.result || ''));
        setCameraError('');
      };
      reader.readAsDataURL(file);
      stopCamera();
    }, 'image/jpeg', 0.92);
  }
  async function submit(event) {
    event.preventDefault();
    if (['STUDENT', 'FACULTY', 'STAFF'].includes(user?.role) && mobile.trim()) {
      const digits = mobile.replace(/\D/g, '');
      if (!/^\+?[\d\s().-]+$/.test(mobile.trim()) || digits.length < 7 || digits.length > 15) {
        setProfileError('Enter a valid phone number with 7 to 15 digits. You may use a leading +, spaces, parentheses, periods, or hyphens.');
        return;
      }
    }
    setProfileError('');
    const data = new FormData();
    data.set('name', name.trim());
    data.set('email', email.trim());
    if (['STUDENT', 'FACULTY', 'STAFF'].includes(user?.role)) data.set('mobile', mobile.trim());
    if (photoFile) data.set('profile_picture', photoFile);
    if (clearPicture) data.set('clear_profile_picture', 'true');
    if (await onSave(data)) setEditing(false);
  }
  function cancelEdit() {
    setName(user?.display_name || '');
    setEmail(user?.email || '');
    setMobile(user?.mobile || '');
    setProfileError('');
    setPhotoPreview(user?.profile_picture || '');
    setPhotoFile(null);
    setCropSource('');
    setClearPicture(false);
    setEditing(false);
  }
  const initials = (user?.display_name || user?.username || 'U')[0]?.toUpperCase();
  const details = [['Full name', user?.display_name], ['Email', user?.email], ['Username', user?.username], ['Role', user?.role === 'STAFF' ? 'Managing Staff' : user?.role], ['Mobile', user?.mobile], [user?.role === 'STAFF' ? 'Responsibility' : 'Department', user?.department], ['Admission number', user?.admission_number], ['Admission date', user?.admission_date], ['Admission recorded at', user?.admission_recorded_at], ['Account status', user?.profile_status]].filter(([label]) => {
    if (label === 'Role' && user?.role === 'STUDENT') return false;
    if (['Admission number', 'Admission date', 'Admission recorded at'].includes(label) && ['ADMIN', 'STAFF', 'FACULTY'].includes(user?.role)) return false;
    if (['Department', 'Responsibility', 'Mobile'].includes(label) && user?.role === 'ADMIN') return false;
    return true;
  });
  const roleSubtitle = user?.role ? `${user.role === 'ADMIN' ? 'Administrator' : user.role === 'STAFF' ? 'Managing Staff' : user.role === 'FACULTY' ? 'Faculty Member' : 'Student'} account` : 'User account';
  const activePhotoUrl = editing ? photoPreview : (user?.profile_picture || '');
  const fullPhotoModal = showFullPhoto && activePhotoUrl ? (
    <SwipeModalBackdrop onClose={() => setShowFullPhoto(false)}>
      <section className="create-card profile-photo-lightbox" role="dialog" aria-modal="true" aria-labelledby="full-photo-title">
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div>
            <p className="eyebrow">PROFILE PICTURE</p>
            <h3 id="full-photo-title" className="m-0">{user?.display_name || user?.username || 'Profile photo'}</h3>
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={() => setShowFullPhoto(false)}>
            <AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span>
          </button>
        </div>
        <div className="profile-lightbox-frame mt-3">
          <img src={activePhotoUrl} alt={user?.display_name || 'Profile picture'} />
        </div>
      </section>
    </SwipeModalBackdrop>
  ) : null;
  const renderAvatar = (src, alt) => (
    <div className="profile-avatar-wrapper">
      {src ? (
        <button
          type="button"
          className={`avatar profile-avatar profile-avatar-btn avatar-${(user?.role || '').toLowerCase()}`}
          onClick={() => setShowFullPhoto(true)}
          title="Click to view full profile picture"
          aria-label="View full profile picture"
        >
          <img src={src} alt={alt} loading="lazy" decoding="async" />
        </button>
      ) : (
        <div className={`avatar profile-avatar avatar-${(user?.role || '').toLowerCase()}`}>{initials}</div>
      )}
      {user?.role === 'ADMIN' && <span className="avatar-corner-badge badge-admin" title="Administrator"><AppIcon name="shield" size={12} /></span>}
      {user?.role === 'STAFF' && <span className="avatar-corner-badge badge-staff" title="Managing Staff"><AppIcon name="Managing Staff" size={12} /></span>}
      {user?.role === 'FACULTY' && <span className="avatar-corner-badge badge-faculty" title="Faculty"><AppIcon name="Faculty" size={12} /></span>}
      {user?.role === 'STUDENT' && <span className="avatar-corner-badge badge-student" title="Student"><AppIcon name="graduation" size={12} /></span>}
    </div>
  );
  if (!editing) return <section className="panel profile-panel">
    <div className="profile-heading">{renderAvatar(user?.profile_picture, 'Profile')}<div className="profile-heading-copy"><div className="d-flex align-items-center gap-2 flex-wrap"><h3 className="m-0">{user?.display_name || 'Profile information'}</h3>{user?.role && <RoleBadge role={user.role} size="lg" />}</div><p className="mt-1 mb-0">{roleSubtitle}</p></div><div className="profile-action-group"><button type="button" className="btn btn-primary button-icon" onClick={() => setEditing(true)}><AppIcon name="edit" size={16} />Edit profile</button><button type="button" className="btn btn-outline-secondary button-icon profile-signout-btn" onClick={onLogout}><AppIcon name="logout" size={16} />Sign out</button></div></div>
    <dl className="profile-details">{details.map(([label, value]) => <div className="profile-detail" key={label}><dt>{label}</dt><dd>{value ? formatRecordValue(label, value) : 'Not provided'}</dd></div>)}</dl>
    {fullPhotoModal}
  </section>;
  return <form className="panel profile-panel" onSubmit={submit}>
    <div className="profile-heading">{renderAvatar(photoPreview, 'Profile preview')}<div className="profile-heading-copy"><div className="d-flex align-items-center gap-2 flex-wrap"><h3 className="m-0">Edit profile</h3>{user?.role && <RoleBadge role={user.role} size="lg" />}</div><p className="mt-1 mb-0">{roleSubtitle}</p></div></div>
    <div className="profile-photo-control"><span className="form-label">Profile picture</span><input ref={galleryInput} className="visually-hidden" type="file" accept="image/*" onChange={choosePhoto} /><input ref={cameraInput} className="visually-hidden" type="file" accept="image/*" capture="user" onChange={choosePhoto} /><div className="profile-photo-actions"><button type="button" className="btn btn-outline-primary button-icon" onClick={openCamera}><AppIcon name="camera" size={16} />Use camera</button><button type="button" className="btn btn-outline-secondary button-icon" onClick={() => galleryInput.current?.click()}><AppIcon name="image" size={16} />Choose from gallery</button>{photoPreview && <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setCropSource(photoPreview)}><AppIcon name="crop" size={15} />Crop</button>}{photoPreview && <button type="button" className="btn btn-sm btn-outline-secondary button-icon" onClick={() => setShowFullPhoto(true)}><AppIcon name="expand" size={15} />View full</button>}{photoPreview && <button type="button" className="btn btn-sm btn-outline-danger button-icon" onClick={() => { setPhotoPreview(''); setPhotoFile(null); setClearPicture(true); }}><AppIcon name="trash" size={15} />Remove picture</button>}</div><small>PNG, JPG, GIF, or WebP. Up to 5 MB.</small></div>
    {profileError && <div className="alert alert-danger mt-3 mb-0" role="alert">{profileError}</div>}
    <div className="profile-form-grid"><label className="profile-field"><span className="form-label">Full name</span><input className="form-control" value={name} onChange={event => setName(event.target.value)} autoComplete="name" maxLength={200} required /></label><label className="profile-field"><span className="form-label">Email</span><input className="form-control" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required /></label>{['STUDENT', 'FACULTY', 'STAFF'].includes(user?.role) && <label className="profile-field"><span className="form-label">Mobile</span><input className="form-control" type="tel" value={mobile} onChange={event => { setMobile(event.target.value); setProfileError(''); }} autoComplete="tel" maxLength={30} aria-invalid={Boolean(profileError)} /></label>}<label className="profile-field"><span className="form-label">Username</span><input className="form-control" value={user?.username || ''} readOnly aria-readonly="true" /></label></div>
    <div className="profile-save-row"><button type="button" className="btn btn-outline-secondary" onClick={cancelEdit} disabled={saving}>Cancel</button><button className="btn btn-primary button-icon" disabled={saving}><AppIcon name="save" size={16} />{saving ? 'Saving...' : 'Save profile'}</button></div>
    {cameraOpen && <SwipeModalBackdrop className="camera-modal-backdrop" role="presentation" onClose={stopCamera}><section className="camera-modal" role="dialog" aria-modal="true" aria-labelledby="camera-title"><div className="crop-modal-heading"><div><h3 id="camera-title">Take profile photo</h3><p>Position yourself in the camera preview.</p></div><button type="button" className="btn btn-sm btn-outline-secondary button-icon btn-mobile-icon" aria-label="Close" title="Close" onClick={stopCamera}><AppIcon name="close" size={15} /><span className="mobile-btn-label">Close</span></button></div>{cameraError && <div className="alert alert-warning mt-3 mb-0" role="alert"><div>{cameraError}</div><div className="mt-2"><button type="button" className="btn btn-sm btn-primary button-icon" onClick={() => { stopCamera(); cameraInput.current?.click(); }}><AppIcon name="camera" size={15} />Take photo with device camera</button></div></div>}{cameraStream.current && <video ref={videoRef} className="camera-preview" autoPlay playsInline muted />}{cameraStream.current && <div className="crop-actions"><button type="button" className="btn btn-outline-secondary" onClick={stopCamera}>Cancel</button><button type="button" className="btn btn-primary" onClick={captureCameraPhoto}>Capture photo</button></div>}</section></SwipeModalBackdrop>}    {cropSource && <ImageCropModal imageUrl={cropSource} title="Crop profile picture" subtitle="Drag the image and adjust zoom to frame your photo." confirmLabel="Use cropped photo" fileNamePrefix="profile-picture" outputWidth={512} outputHeight={512} onCancel={() => setCropSource('')} onApply={(file, preview) => { setPhotoFile(file); setPhotoPreview(preview); setClearPicture(false); setCropSource(''); }} />}
    {fullPhotoModal}
  </form>;
}
function CredentialsSettingsImpl({ user, onSave, saving }) {
  const [editing, setEditing] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const canEditUsername = ['FACULTY', 'STAFF'].includes(user?.role);
  async function submit(event) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    if (/^\d+$/.test(newPassword)) {
      setError('The password cannot contain only numbers.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new password and confirmation do not match.');
      return;
    }
    const payload = { current_password: currentPassword, new_password: newPassword, confirm_password: confirmPassword };
    if (canEditUsername) payload.new_username = newUsername.trim();
    if (await onSave(payload)) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setEditing(false);
    }
  }
  function cancel() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setNewUsername(user?.username || '');
    setError('');
    setEditing(false);
  }
  return <section className="panel credential-settings">
    <div className="security-heading"><div><h3 className="icon-heading"><AppIcon name="shield" size={18} />Account security</h3><p>{canEditUsername ? 'Change your temporary username and password.' : 'Change your temporary password.'}</p></div>{!editing && <button type="button" className="btn btn-outline-primary button-icon" onClick={() => setEditing(true)}><AppIcon name={canEditUsername ? 'key' : 'shield'} size={16} />{canEditUsername ? 'Change credentials' : 'Change password'}</button>}</div>
    {editing && <form onSubmit={submit} className="credential-edit-form">
      {canEditUsername && <label className="profile-field"><span className="form-label">New username</span><input className="form-control" autoComplete="username" value={newUsername} onChange={event => { setNewUsername(event.target.value); setError(''); }} maxLength={150} required /></label>}
      <label className="profile-field"><span className="form-label">Current password</span><input className="form-control" type="password" autoComplete="current-password" value={currentPassword} onChange={event => { setCurrentPassword(event.target.value); setError(''); }} required /></label>
      <label className="profile-field"><span className="form-label">New password</span><input className="form-control" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={event => { setNewPassword(event.target.value); setError(''); }} required /><PasswordStrengthChecklist password={newPassword} confirmPassword={confirmPassword} /></label>
      <label className="profile-field"><span className="form-label">Confirm new password</span><input className="form-control" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={event => { setConfirmPassword(event.target.value); setError(''); }} required /></label>
      {error && <div className="alert alert-danger mb-0" role="alert">{error}</div>}
      <div className="profile-save-row"><button type="button" className="btn btn-outline-secondary" onClick={cancel} disabled={saving}>Cancel</button><button className="btn btn-primary button-icon" disabled={saving}><AppIcon name="save" size={16} />{saving ? 'Saving...' : 'Save security changes'}</button></div>
    </form>}
  </section>;
}

export const ProfilePage = React.memo(ProfilePageImpl);

export const CredentialsSettings = React.memo(CredentialsSettingsImpl);

function PushNotificationSettingsImpl({ pwa, user, notifyToast }) {
  const push = pwa?.push || {};
  const roleAlerts = user?.role === 'STUDENT'
    ? 'Notices & events for students/batches and leave request status updates'
    : user?.role === 'FACULTY'
      ? 'Faculty announcements, assigned tasks, and leave updates'
      : 'Institute notices, incoming leave requests, and operational updates';

  const handleToggle = async () => {
    if (push.subscribed) {
      const res = await pwa.disablePushNotifications();
      if (res?.ok) notifyToast?.('Push notifications disabled', 'This device will no longer receive background push alerts.');
      else if (res?.message) notifyToast?.('Could not turn off alerts', res.message, 'error');
    } else {
      const res = await pwa.enablePushNotifications();
      if (res?.ok) notifyToast?.('Push notifications enabled', 'You will now receive real-time alerts even when MIT-ERP is closed.');
      else if (res?.message) notifyToast?.('Push notifications unavailable', res.message, 'error');
    }
  };

  return (
    <section className="panel credential-settings">
      <div className="security-heading">
        <div>
          <h3 className="icon-heading"><AppIcon name="bell" size={18} />PWA push notifications</h3>
          <p>{roleAlerts}</p>
        </div>
        {push.supported && push.enabledOnServer ? (
          <button
            type="button"
            className={`btn button-icon ${push.subscribed ? 'btn-outline-secondary' : 'btn-primary'}`}
            disabled={push.busy}
            onClick={handleToggle}
          >
            <AppIcon name="bell" size={16} />
            {push.busy ? 'Updating...' : push.subscribed ? 'Turn off notifications' : 'Enable push notifications'}
          </button>
        ) : (
          <span className="mod-assign-pill is-unassigned">
            {!push.supported ? 'Requires HTTPS / localhost' : 'Server push disabled'}
          </span>
        )}
      </div>
      <div className="d-flex align-items-center gap-2 flex-wrap mt-2">
        <span className={`mod-assign-pill ${push.subscribed ? 'is-completed' : push.permission === 'denied' ? 'is-due' : 'is-unassigned'}`}>
          {push.subscribed ? 'Active on this device' : push.permission === 'denied' ? 'Blocked in browser' : 'Not enabled on this device'}
        </span>
        <small className="muted">Zero background battery polling — alerts arrive only when an event happens.</small>
      </div>
      {push.error && <div className="alert alert-warning mt-3 mb-0 py-2 px-3" role="alert" style={{ fontSize: 13 }}>{push.error}</div>}
    </section>
  );
}

export const PushNotificationSettings = React.memo(PushNotificationSettingsImpl);

function AppLockSettingsImpl({ user, notifyToast, onLockNow }) {
  const [config, setConfig] = useState(() => readAppLockConfig(user?.id));
  const [editing, setEditing] = useState(false);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setConfig(readAppLockConfig(user?.id));
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    isBiometricSupported().then(ok => {
      if (active) setBiometricAvailable(Boolean(ok));
    });
    return () => { active = false; };
  }, []);

  const enabled = Boolean(config?.pinHash);
  const biometricEnabled = Boolean(config?.biometricId);

  async function savePin(event) {
    event.preventDefault();
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter a 4-digit numeric PIN.');
      return;
    }
    if (pin !== confirmPin) {
      setError('Both PIN entries must match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const next = await enablePinLock(user?.id, pin);
      setConfig(next);
      setPin('');
      setConfirmPin('');
      setEditing(false);
      notifyToast?.('Quick PIN saved', 'MIT-ERP will ask for your 4-digit PIN when reopening or resuming.');
    } catch (err) {
      setError(err?.message || 'Could not save quick PIN.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleBiometric() {
    if (!user?.id || busy) return;
    setBusy(true);
    setError('');
    try {
      if (biometricEnabled) {
        const next = clearBiometricUnlock(user.id);
        setConfig(next);
        notifyToast?.('Biometric unlock removed', 'Quick unlock now uses your 4-digit PIN only.');
      } else {
        const next = await registerBiometricUnlock(user.id, user);
        setConfig(next);
        notifyToast?.('Biometric unlock enabled', 'You can now unlock MIT-ERP with Fingerprint or Face ID.');
      }
    } catch (err) {
      setError(err?.message || 'Could not update biometric unlock.');
    } finally {
      setBusy(false);
    }
  }

  function handleDisable() {
    disableAppLock(user?.id);
    setConfig(null);
    setEditing(false);
    setPin('');
    setConfirmPin('');
    setError('');
    notifyToast?.('App lock disabled', 'MIT-ERP will open directly while your session is active.');
  }

  return (
    <section className="panel credential-settings">
      <div className="security-heading">
        <div>
          <h3 className="icon-heading"><AppIcon name="lock" size={18} />Quick unlock (PIN &amp; Biometric)</h3>
          <p>Lock returning sessions on this device with a 4-digit PIN and optional Fingerprint / Face ID.</p>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          {enabled && onLockNow && (
            <button type="button" className="btn btn-outline-secondary button-icon" onClick={onLockNow}>
              <AppIcon name="lock" size={15} />Lock now
            </button>
          )}
          <button type="button" className="btn btn-outline-primary button-icon" onClick={() => { setEditing(e => !e); setError(''); }}>
            <AppIcon name="lock" size={15} />{editing ? 'Cancel' : enabled ? 'Change PIN' : 'Enable Quick PIN'}
          </button>
          {enabled && !editing && (
            <button type="button" className="btn btn-outline-danger button-icon" onClick={handleDisable}>
              <AppIcon name="trash" size={15} />Turn off
            </button>
          )}
        </div>
      </div>

      <div className="d-flex align-items-center gap-2 flex-wrap mt-2">
        <span className={`mod-assign-pill ${enabled ? 'is-completed' : 'is-unassigned'}`}>
          {enabled ? 'Quick PIN active on this device' : 'Not configured on this device'}
        </span>
        {enabled && biometricAvailable && (
          <button
            type="button"
            className={`btn btn-sm button-icon ${biometricEnabled ? 'btn-outline-secondary' : 'btn-outline-primary'}`}
            disabled={busy}
            onClick={toggleBiometric}
          >
            <AppIcon name="fingerprint" size={14} />
            {biometricEnabled ? 'Remove Fingerprint / Face ID' : 'Add Fingerprint / Face ID'}
          </button>
        )}
      </div>

      {error && <div className="alert alert-danger mt-3 mb-0 py-2 px-3" role="alert" style={{ fontSize: 13 }}>{error}</div>}

      {editing && (
        <form onSubmit={savePin} className="credential-edit-form mt-3">
          <div className="row g-2">
            <div className="col-sm-6">
              <label className="form-label" htmlFor="quick-pin-input">4-digit PIN</label>
              <input
                id="quick-pin-input"
                className="form-control"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                placeholder="••••"
                value={pin}
                onChange={event => { setPin(event.target.value.replace(/\D/g, '').slice(0, 4)); setError(''); }}
                required
              />
            </div>
            <div className="col-sm-6">
              <label className="form-label" htmlFor="quick-pin-confirm">Confirm 4-digit PIN</label>
              <input
                id="quick-pin-confirm"
                className="form-control"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                placeholder="••••"
                value={confirmPin}
                onChange={event => { setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 4)); setError(''); }}
                required
              />
            </div>
          </div>
          <div className="profile-save-row">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setEditing(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary button-icon" disabled={busy}>
              <AppIcon name="save" size={15} />{busy ? 'Saving...' : 'Save Quick PIN'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export const AppLockSettings = React.memo(AppLockSettingsImpl);

function AppearanceSettingsImpl() {
  const { preference, resolved } = useThemePreference();
  const statusLabel = preference === 'system'
    ? `Following system (${resolved === 'dark' ? 'Dark' : 'Light'})`
    : preference === 'dark'
      ? 'Dark theme active'
      : 'Light theme active';

  return (
    <section className="panel credential-settings">
      <div className="security-heading">
        <div>
          <h3 className="icon-heading"><AppIcon name={preference === 'dark' ? 'moon' : preference === 'light' ? 'sun' : 'monitor'} size={18} />Appearance &amp; theme</h3>
          <p>Switch between Light, Dark, or follow your device&apos;s System appearance.</p>
        </div>
        <div style={{ minWidth: 'min(260px, 100%)' }}>
          <ThemeSegmentedControl ariaLabel="Appearance theme" />
        </div>
      </div>
      <div className="d-flex align-items-center gap-2 flex-wrap mt-2">
        <span className="mod-assign-pill is-completed">{statusLabel}</span>
      </div>
    </section>
  );
}

export const AppearanceSettings = React.memo(AppearanceSettingsImpl);
