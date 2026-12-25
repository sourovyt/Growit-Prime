//! Restrictive permissions for files that hold secrets at rest (OAuth
//! tokens, rotated cookies, sing-box configs with proxy credentials, the
//! accounts database). This is a safe-win hardening only: contents stay
//! plaintext, but other local users cannot read them.
//!
//! Unix: files 0600, directories 0700.
//! Windows: best effort ACL via icacls, removing inherited entries and
//! granting full control to the current user only. Failures are ignored
//! so a permission hiccup never blocks saving.

use std::path::Path;

pub(crate) fn restrict_private_file(path: &Path) {
  #[cfg(unix)]
  {
    use std::os::unix::fs::PermissionsExt;
    let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
  }
  #[cfg(windows)]
  restrict_windows_acl(path);
  #[cfg(not(any(unix, windows)))]
  let _ = path;
}

pub(crate) fn restrict_private_dir(path: &Path) {
  #[cfg(unix)]
  {
    use std::os::unix::fs::PermissionsExt;
    let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o700));
  }
  #[cfg(windows)]
  restrict_windows_acl(path);
  #[cfg(not(any(unix, windows)))]
  let _ = path;
}

/// Write a file holding secrets, creating it with restrictive permissions
/// from the start on Unix so there is no world-readable window.
pub(crate) fn write_private_file(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
  #[cfg(unix)]
  {
    use std::io::Write;
    use std::os::unix::fs::OpenOptionsExt;
    let mut file = std::fs::OpenOptions::new()
      .write(true)
      .create(true)
      .truncate(true)
      .mode(0o600)
      .open(path)?;
    file.write_all(bytes)?;
    // The mode above only applies to newly created files; enforce it for
    // pre-existing files too.
    restrict_private_file(path);
    Ok(())
  }
  #[cfg(not(unix))]
  {
    std::fs::write(path, bytes)?;
    restrict_private_file(path);
    Ok(())
  }
}

#[cfg(windows)]
fn restrict_windows_acl(path: &Path) {
  use std::os::windows::process::CommandExt;
  let Ok(user) = std::env::var("USERNAME") else {
    return;
  };
  if user.trim().is_empty() {
    return;
  }
  // CREATE_NO_WINDOW: do not flash a console window for icacls.
  let _ = std::process::Command::new("icacls")
    .arg(path)
    .args(["/inheritance:r", "/grant:r", &format!("{user}:F")])
    .creation_flags(0x0800_0000)
    .stdin(std::process::Stdio::null())
    .stdout(std::process::Stdio::null())
    .stderr(std::process::Stdio::null())
    .status();
}
