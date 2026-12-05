use std::{
    fs,
    io::Write,
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use tauri::{AppHandle, Manager};

const FILE: &str = "trading_journal_data.json";
const KEEP_BACKUPS: usize = 14;

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

/// Days since 1970-01-01 -> "YYYY-MM-DD" (UTC).
fn civil(z: i64) -> String {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    format!("{:04}-{:02}-{:02}", y, m, d)
}

fn today() -> String {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    civil((secs / 86_400) as i64)
}

/// Keep one copy of the previous data per day (last 14 days).
fn daily_backup(dir: &PathBuf, current: &PathBuf) {
    if !current.exists() {
        return;
    }
    let bak = dir.join(format!("trading_journal_data.{}.bak.json", today()));
    if !bak.exists() {
        let _ = fs::copy(current, &bak);
        let mut olds: Vec<PathBuf> = fs::read_dir(dir)
            .map(|rd| {
                rd.filter_map(|e| e.ok())
                    .map(|e| e.path())
                    .filter(|p| {
                        p.file_name()
                            .and_then(|n| n.to_str())
                            .map(|n| n.starts_with("trading_journal_data.") && n.ends_with(".bak.json"))
                            .unwrap_or(false)
                    })
                    .collect()
            })
            .unwrap_or_default();
        olds.sort();
        if olds.len() > KEEP_BACKUPS {
            for p in &olds[..olds.len() - KEEP_BACKUPS] {
                let _ = fs::remove_file(p);
            }
        }
    }
}

#[tauri::command]
fn load_data(app: AppHandle) -> Result<String, String> {
    let p = data_dir(&app)?.join(FILE);
    if !p.exists() {
        return Ok(String::new());
    }
    fs::read_to_string(p).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_data(app: AppHandle, json: String) -> Result<(), String> {
    let v: serde_json::Value = serde_json::from_str(&json).map_err(|_| "bad json".to_string())?;
    if v.get("journal").is_none() {
        return Err("not journal data".into());
    }
    let dir = data_dir(&app)?;
    let p = dir.join(FILE);
    daily_backup(&dir, &p);
    let tmp = dir.join(format!("{}.tmp", FILE));
    {
        let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(json.as_bytes()).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }
    fs::rename(&tmp, &p).map_err(|e| e.to_string()) // atomic: never leaves a half-written file
}

#[tauri::command]
fn data_path(app: AppHandle) -> Result<String, String> {
    Ok(data_dir(&app)?.join(FILE).to_string_lossy().into_owned())
}

/// Chart screenshots are plain image files in "<data folder>/trade charts" (same folder name as the old PC version).
fn charts_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = data_dir(app)?.join("trade charts");
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

fn safe_name(n: &str) -> Result<String, String> {
    if n.is_empty() || n.len() > 200 || n.contains('/') || n.contains('\\') || n.contains("..") {
        return Err("bad file name".into());
    }
    Ok(n.to_string())
}

#[tauri::command]
fn chart_list(app: AppHandle) -> Result<Vec<String>, String> {
    let d = charts_dir(&app)?;
    let mut v: Vec<String> = Vec::new();
    for ent in fs::read_dir(d).map_err(|e| e.to_string())? {
        let ent = ent.map_err(|e| e.to_string())?;
        if ent.path().is_file() {
            if let Some(n) = ent.file_name().to_str() {
                if !n.ends_with(".tmp") {
                    v.push(n.to_string());
                }
            }
        }
    }
    Ok(v)
}

#[tauri::command]
fn chart_read(app: AppHandle, name: String) -> Result<String, String> {
    let p = charts_dir(&app)?.join(safe_name(&name)?);
    let b = fs::read(p).map_err(|e| e.to_string())?;
    Ok(STANDARD.encode(b))
}

#[tauri::command]
fn chart_write(app: AppHandle, name: String, b64: String) -> Result<(), String> {
    let nm = safe_name(&name)?;
    let bytes = STANDARD.decode(b64.as_bytes()).map_err(|e| e.to_string())?;
    let d = charts_dir(&app)?;
    let tmp = d.join(format!("{}.tmp", nm));
    fs::write(&tmp, &bytes).map_err(|e| e.to_string())?;
    fs::rename(&tmp, d.join(nm)).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![load_data, save_data, data_path, chart_list, chart_read, chart_write])
        .run(tauri::generate_context!())
        .expect("error while running AI Trade Journal");
}
