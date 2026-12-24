// Nexus Realm
// File: update/release.rs
// Purpose: Reads official GitHub releases, checks their checksums and downloads their files.

use crate::definitions;
use crate::definitions::ManagedTool;
use crate::detection::tools::{major, parse_version};
use crate::engine::{Failure, exit};
use crate::logging::Progress;
use crate::verification::{parse_checksums, sha256_bytes};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::mpsc;
use std::time::Duration;

#[derive(Debug, Clone, serde::Serialize)]
pub struct Release {
    pub version: String,
    pub notes: String,
    pub zip_url: String,
    pub zip_sha256: String,
    pub setup_url: Option<String>,
    pub setup_sha256: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ReleaseSource {
    api: String,
    download_prefix: String,
}

const NODE_VERSIONS: &str = "https://nodejs.org/dist/index.json";

fn agent(seconds: u64) -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(seconds)))
        .user_agent(format!("MultiMessageCopy-Setup/{}", crate::VERSION))
        .build()
        .into()
}

pub fn download(url: &str, limit: u64) -> Result<Vec<u8>, String> {
    let mut response = agent(180).get(url).call().map_err(|error| format!("The download failed: {error}"))?;
    response
        .body_mut()
        .with_config()
        .limit(limit)
        .read_to_vec()
        .map_err(|error| format!("The download failed: {error}"))
}

fn number(text: &str) -> Option<String> {
    let digits = text
        .trim_start_matches('v')
        .split(|c: char| !(c.is_ascii_digit() || c == '.'))
        .next()?
        .trim_end_matches('.');
    (digits.split('.').count() >= 3).then(|| digits.to_string())
}

fn download_text(url: &str, site: &str) -> Result<String, String> {
    let request = agent(30).get(url).header("Cache-Control", "no-cache, no-store").header("Pragma", "no-cache");
    let request = if site == "GitHub" {
        request.header("Accept", "application/vnd.github+json")
    } else {
        request
    };
    let mut response = request.call().map_err(|error| format!("{site} did not answer: {error}"))?;
    response
        .body_mut()
        .with_config()
        .limit(4 * 1024 * 1024)
        .read_to_string()
        .map_err(|error| format!("{site} did not answer: {error}"))
}

impl ReleaseSource {
    pub fn official() -> Self {
        let plugin = &definitions::get().plugin;
        Self {
            api: plugin.release_api.clone(),
            download_prefix: format!("{}/releases/download/", plugin.repo),
        }
    }

    pub fn custom(api: &str) -> Result<Self, String> {
        let local = ["http://127.0.0.1:", "http://localhost:"].iter().any(|prefix| api.starts_with(prefix));
        if api.starts_with("https://api.github.com/repos/") && api.ends_with("/releases/latest") {
            let repo = api.trim_start_matches("https://api.github.com/repos/").trim_end_matches("/releases/latest");
            return Ok(Self {
                api: api.into(),
                download_prefix: format!("https://github.com/{repo}/releases/download/"),
            });
        }
        if !local {
            return Err("Only GitHub or a release server on this computer can be used.".into());
        }
        let origin_end = api[7..].find('/').map_or(api.len(), |index| index + 7);
        Ok(Self {
            api: api.into(),
            download_prefix: format!("{}/", &api[..origin_end]),
        })
    }

    pub fn is_official(&self) -> bool {
        self.api == definitions::get().plugin.release_api
    }

    pub fn is_local(&self) -> bool {
        self.download_prefix.starts_with("http://")
    }

    pub fn tool_url(&self, tool: &ManagedTool) -> String {
        if self.is_local() {
            format!("{}tools/{}", self.download_prefix, tool.url.rsplit('/').next().unwrap_or_default())
        } else {
            tool.url.clone()
        }
    }

    fn version_url(&self, official: String, name: &str) -> String {
        if self.is_local() {
            format!("{}versions/{name}", self.download_prefix)
        } else {
            official
        }
    }

    pub fn newest_version(&self, repo: &str) -> Result<String, String> {
        let url = self.version_url(format!("https://api.github.com/repos/{repo}/releases/latest"), repo);
        let json: Value = serde_json::from_str(&download_text(&url, "GitHub")?).map_err(|_| "GitHub sent an answer that is not valid.".to_string())?;
        json.get("tag_name")
            .and_then(Value::as_str)
            .and_then(number)
            .ok_or_else(|| "GitHub sent an answer that is not valid.".to_string())
    }

    pub fn newest_node(&self, line: u64) -> Result<String, String> {
        let url = self.version_url(NODE_VERSIONS.into(), "node");
        let list: Vec<Value> = serde_json::from_str(&download_text(&url, "nodejs.org")?).unwrap_or_default();
        list.iter()
            .filter_map(|item| number(item.get("version")?.as_str()?))
            .filter(|version| major(version) == line)
            .max_by_key(|version| parse_version(version))
            .ok_or_else(|| format!("nodejs.org does not list Node.js {line}."))
    }

    pub fn latest(&self) -> Result<Release, String> {
        self.read(&self.api, true)
    }

    pub fn tagged(&self, version: &str) -> Result<Release, String> {
        if parse_version(version).is_none() {
            return Err(format!("'{version}' is not a version number."));
        }
        let url = match self.api.strip_suffix("/latest") {
            Some(base) => format!("{base}/tags/{version}"),
            None => format!("{}/tags/{version}", self.api),
        };
        let release = self.read(&url, false)?;
        if release.version != version {
            return Err("GitHub sent an answer that is not valid.".into());
        }
        Ok(release)
    }

    fn read(&self, url: &str, whole: bool) -> Result<Release, String> {
        let json: Value = serde_json::from_str(&download_text(url, "GitHub")?).map_err(|_| "GitHub sent an answer that is not valid.".to_string())?;
        let version = json.get("tag_name").and_then(Value::as_str).unwrap_or("").trim_start_matches('v').to_string();
        if version.split('.').count() != 3
            || parse_version(&version).is_none()
            || json.get("draft").and_then(Value::as_bool).unwrap_or(false)
            || json.get("prerelease").and_then(Value::as_bool).unwrap_or(false)
        {
            return Err("The newest release on GitHub is not valid.".into());
        }
        let assets: Vec<&Value> = json.get("assets").and_then(Value::as_array).map(|items| items.iter().collect()).unwrap_or_default();
        let asset = |name: &str| assets.iter().find(|item| item.get("name").and_then(Value::as_str) == Some(name)).copied();
        let url_of = |item: &Value| item.get("browser_download_url").and_then(Value::as_str).unwrap_or("").to_string();
        let digest_of = |item: &Value| {
            item.get("digest")
                .and_then(Value::as_str)
                .and_then(|text| text.strip_prefix("sha256:"))
                .map(str::to_ascii_lowercase)
        };
        let plugin = &definitions::get().plugin;
        let is_ready = |name: &str| {
            asset(name).is_some_and(|item| {
                item.get("state").and_then(Value::as_str).is_none_or(|state| state == "uploaded")
                    && item.get("size").and_then(Value::as_u64) != Some(0)
                    && if self.is_official() {
                        url_of(item) == format!("{}{version}/{name}", self.download_prefix)
                    } else {
                        url_of(item).starts_with(&self.download_prefix)
                    }
            })
        };
        let missing = [&plugin.setup_asset, &plugin.checksum_asset]
            .into_iter()
            .chain(&plugin.script_assets)
            .find(|name| !is_ready(name));
        if whole && let Some(name) = missing {
            return Err(format!("Release {version} has no {name}."));
        }
        let zip = asset(&plugin.release_asset).ok_or_else(|| format!("Release {version} has no {}.", plugin.release_asset))?;
        let expected = format!("{}{version}/{}", self.download_prefix, plugin.release_asset);
        let zip_url = url_of(zip);
        if (self.is_official() && zip_url != expected) || !zip_url.starts_with(&self.download_prefix) {
            return Err(format!("Release {version} points to a file outside the official release."));
        }
        let mut sums = Vec::new();
        if let Some(list) = asset(&plugin.checksum_asset) {
            let list_url = url_of(list);
            if list_url.starts_with(&self.download_prefix) {
                sums = parse_checksums(&String::from_utf8_lossy(&download(&list_url, 1024 * 1024)?));
            }
        }
        let from_sums = |name: &str| sums.iter().find(|(file, _)| file == name).map(|(_, hash)| hash.clone());
        let zip_sha256 = digest_of(zip)
            .or_else(|| from_sums(&plugin.release_asset))
            .filter(|hash| hash.len() == 64)
            .ok_or_else(|| format!("Release {version} has no file with a checksum."))?;
        if whole && from_sums(&plugin.release_asset).as_ref() != Some(&zip_sha256) {
            return Err("The checksum does not match the release. Nothing was changed.".into());
        }
        let setup = asset(&plugin.setup_asset).filter(|item| url_of(item).starts_with(&self.download_prefix));
        Ok(Release {
            notes: json.get("body").and_then(Value::as_str).unwrap_or("").to_string(),
            setup_url: setup.map(url_of),
            setup_sha256: setup.and_then(digest_of).or_else(|| from_sums(&plugin.setup_asset)),
            zip_url,
            zip_sha256,
            version,
        })
    }
}

pub fn fetch_verified(url: &str, sha256: &str, limit: u64) -> Result<Vec<u8>, String> {
    let bytes = download(url, limit)?;
    if sha256_bytes(&bytes) != sha256.to_ascii_lowercase() {
        return Err("The checksum does not match the release. Nothing was changed.".into());
    }
    Ok(bytes)
}

fn read_parts(url: &str, sender: &mpsc::SyncSender<Result<Vec<u8>, String>>) -> Result<(), String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_connect(Some(Duration::from_secs(30)))
        .timeout_recv_response(Some(Duration::from_secs(60)))
        .timeout_per_read(Some(Duration::from_secs(60)))
        .https_only(url.starts_with("https://"))
        .user_agent(format!("MultiMessageCopy-Setup/{}", crate::VERSION))
        .build()
        .into();
    let response = agent.get(url).call().map_err(|error| error.to_string())?;
    let mut reader = response.into_body().into_reader();
    loop {
        let mut part = vec![0u8; 1 << 16];
        let read = reader.read(&mut part).map_err(|error| error.to_string())?;
        if read == 0 {
            return Ok(());
        }
        part.truncate(read);
        if sender.send(Ok(part)).is_err() {
            return Ok(());
        }
    }
}

pub fn fetch_file(url: &str, sha256: &str, bytes: u64, file: &Path, progress: &Progress, report: impl Fn(f32)) -> Result<(), Failure> {
    let failed = |reason: String| Failure::new(exit::DOWNLOAD, format!("The download failed: {reason}"));
    let (sender, receiver) = mpsc::sync_channel(32);
    let address = url.to_string();
    std::thread::spawn(move || {
        if let Err(error) = read_parts(&address, &sender) {
            let _ = sender.send(Err(error));
        }
    });
    let mut output = std::fs::File::create(file)?;
    let mut hasher = Sha256::new();
    let mut total = 0u64;
    loop {
        if progress.cancelled() {
            return Err(Failure::new(exit::CANCELLED, "Stopped by you."));
        }
        match receiver.recv_timeout(Duration::from_millis(100)) {
            Ok(Ok(part)) => {
                total += part.len() as u64;
                if total > bytes {
                    return Err(failed("the file is larger than expected.".into()));
                }
                hasher.update(&part);
                output.write_all(&part)?;
                report(total as f32 / bytes as f32);
            }
            Ok(Err(reason)) => return Err(failed(reason)),
            Err(mpsc::RecvTimeoutError::Timeout) => {}
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        }
    }
    let hash: String = hasher.finalize().iter().map(|byte| format!("{byte:02x}")).collect();
    if hash != sha256 {
        return Err(Failure::new(exit::DOWNLOAD, "The checksum of the downloaded file is wrong, so it is not used."));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_github_or_local_servers_are_allowed() {
        assert!(ReleaseSource::custom("https://evil.example/releases/latest").is_err());
        assert!(ReleaseSource::custom("http://192.168.0.2:80/api").is_err());
        assert_eq!(ReleaseSource::custom("http://127.0.0.1:47631/api").unwrap().download_prefix, "http://127.0.0.1:47631/");
        assert!(ReleaseSource::official().is_official());
    }

    #[test]
    fn version_numbers_are_read_from_tags() {
        assert_eq!(number("v1.7.3").as_deref(), Some("1.7.3"));
        assert_eq!(number("v2.56.1.windows.2").as_deref(), Some("2.56.1"));
        assert_eq!(number("nightly"), None);
    }
}
