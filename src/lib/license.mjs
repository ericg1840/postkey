// The license number as it reads on a post, or "" when the agent hasn't
// chosen to show it. A bare number gets a label; one typed with its own
// ("DRE #01234567", "Lic. 98765") is left as written.
export function licenseText({ licenseNumber, showLicenseOnPosts } = {}) {
  const number = String(licenseNumber || "").trim();
  if (!showLicenseOnPosts || !number) return "";
  return /#|\blic|\bdre\b/i.test(number) ? number : `Lic. #${number}`;
}
