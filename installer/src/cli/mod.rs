// Nexus Realm
// File: cli/mod.rs
// Purpose: The documented command line. Changes run only with --silent, which means the user already confirmed them; otherwise the window opens.

use crate::configuration::data_folder;
use crate::definitions;
use crate::diagnosis;
use crate::engine::{self, NewTarget, Operation, Options, Outcome, exit};
use crate::logging::{Event, Progress};
use crate::recovery::Choice;
use crate::update::check::{self, State};
use crate::update::release::ReleaseSource;
use serde_json::json;
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

pub const HELP: &str = "MultiMessageCopy-Setup [command] [options]

Without a command the installation manager window opens.

Commands
  --detect                 List clients, source folders and installations
  --verify                 Check one installation
  --check-updates          Compare MultiMessageCopy, Vencord, Equicord, the build
                           tools, Vesktop and Equibop with their newest versions
  --install                Install for a new target
  --update                 Update one installation
  --repair                 Install the same version again and rebuild
  --update-mod             Get the newest Vencord or Equicord and rebuild it
  --update-tools           Update the private copies of Node.js and Git
  --rollback               Go back to the newest backup with another version
  --uninstall              Remove MultiMessageCopy from one installation
  --diagnose               Look for problems. Changes nothing
  --recover                Undo a change that was interrupted
  --self-update            Update the installation manager itself
  --manage                 Open the window on the Maintenance page
  --help                   Show this text
  --version                Show the version

Options
  --installation-id ID     The installation to work on (see --detect)
  --source-path PATH       A Vencord or Equicord source folder
  --new-source-in PATH     Download a new source folder into PATH
  --target desktop|web|app The installation target
  --app vesktop|equibop    The app for --target app
  --mod vencord|equicord   The client mod for desktop and web
  --client KEY             The client to connect (see --detect)
  --silent                 Run without the window; only for changes you already confirmed
  --json                   Print events and the result as JSON lines
  --close-clients          Allow closing a client to connect it
  --restart                Restart the clients that load the installation afterwards
  --allow-downgrade        Allow installing an older release
  --force                  Install the same version again
  --setup-tools            Allow private copies of Node.js and Git if they are
                           missing, too old or not working
  --replace-mod            Allow replacing the client mod Discord uses now
  --with-mod-update        With --install, --update or --repair: get the newest
                           Vencord or Equicord first, with one build for both
  --with-tool-updates      Also update the private copies of Node.js and Git
  --release-api URL        Use another release server (GitHub or this computer only)
  --report FILE            With --diagnose: also save a report without private data
  --transaction ID         With --recover: the interrupted change
  --keep-current           With --recover: keep the files as they are now
  --job ID                 Write progress to a job file for the plugin

Exit codes
  0 done, 1 failed, 2 wrong arguments, 3 not found, 4 refused for safety,
  5 download or checksum failed, 6 build failed and was rolled back,
  7 rollback needs your help, 8 cancelled, 9 an interrupted
  change has to be recovered first, 10 already up to date";

#[derive(Debug, Default, Clone)]
pub struct Arguments {
    pub command: Option<String>,
    pub installation_id: Option<String>,
    pub source_path: Option<PathBuf>,
    pub new_source_in: Option<PathBuf>,
    pub target: Option<String>,
    pub app: Option<String>,
    pub mod_id: Option<String>,
    pub client: Option<String>,
    pub silent: bool,
    pub json: bool,
    pub close_clients: bool,
    pub restart: bool,
    pub allow_downgrade: bool,
    pub force: bool,
    pub setup_tools: bool,
    pub replace_mod: bool,
    pub with_mod_update: bool,
    pub with_tool_updates: bool,
    pub release_api: Option<String>,
    pub job: Option<String>,
    pub report: Option<PathBuf>,
    pub transaction: Option<String>,
    pub keep_current: bool,
}

const COMMANDS: [&str; 16] = [
    "--detect",
    "--verify",
    "--check-updates",
    "--install",
    "--update",
    "--repair",
    "--update-mod",
    "--update-tools",
    "--rollback",
    "--uninstall",
    "--diagnose",
    "--recover",
    "--self-update",
    "--manage",
    "--help",
    "--version",
];

pub fn parse(items: &[String]) -> Result<Arguments, String> {
    let mut parsed = Arguments::default();
    let mut index = 0;
    while index < items.len() {
        let item = items[index].as_str();
        let mut value = || -> Result<String, String> {
            index += 1;
            items
                .get(index)
                .cloned()
                .filter(|text| !text.starts_with("--"))
                .ok_or_else(|| format!("{item} needs a value."))
        };
        match item {
            command if COMMANDS.contains(&command) => {
                if parsed.command.is_some() {
                    return Err("Use one command at a time.".into());
                }
                parsed.command = Some(command.trim_start_matches("--").to_string());
            }
            "--installation-id" => parsed.installation_id = Some(value()?.to_ascii_lowercase()),
            "--source-path" => parsed.source_path = Some(PathBuf::from(value()?)),
            "--new-source-in" => parsed.new_source_in = Some(PathBuf::from(value()?)),
            "--target" => parsed.target = Some(value()?),
            "--app" => parsed.app = Some(value()?),
            "--mod" => parsed.mod_id = Some(value()?),
            "--client" => parsed.client = Some(value()?),
            "--release-api" => parsed.release_api = Some(value()?),
            "--job" => parsed.job = Some(value()?),
            "--report" => parsed.report = Some(PathBuf::from(value()?)),
            "--transaction" => parsed.transaction = Some(value()?),
            "--keep-current" => parsed.keep_current = true,
            "--silent" => parsed.silent = true,
            "--json" => parsed.json = true,
            "--close-clients" => parsed.close_clients = true,
            "--restart" => parsed.restart = true,
            "--allow-downgrade" => parsed.allow_downgrade = true,
            "--force" => parsed.force = true,
            "--setup-tools" => parsed.setup_tools = true,
            "--replace-mod" => parsed.replace_mod = true,
            "--with-mod-update" => parsed.with_mod_update = true,
            "--with-tool-updates" => parsed.with_tool_updates = true,
            other => return Err(format!("Unknown argument '{other}'. Run --help.")),
        }
        index += 1;
    }
    if let Some(job) = &parsed.job
        && !(8..=64).contains(&job.len())
    {
        return Err("A job ID has 8 to 64 characters.".into());
    }
    if parsed.job.as_ref().is_some_and(|job| !job.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')) {
        return Err("A job ID may only contain letters, digits and '-'.".into());
    }
    if let Some(target) = &parsed.target
        && !["desktop", "web", "app"].contains(&target.as_str())
    {
        return Err(format!("Unknown target '{target}'. Use desktop, web or app."));
    }
    Ok(parsed)
}

pub fn options(arguments: &Arguments) -> Result<Options, String> {
    Ok(Options {
        close_clients: arguments.close_clients,
        restart: arguments.restart,
        allow_downgrade: arguments.allow_downgrade,
        force: arguments.force,
        setup_tools: arguments.setup_tools,
        replace_mod: arguments.replace_mod,
        update_mod: arguments.with_mod_update,
        update_tools: if arguments.with_tool_updates || arguments.command.as_deref() == Some("update-tools") {
            definitions::get().tools.items.iter().map(|tool| tool.id.clone()).collect()
        } else {
            Vec::new()
        },
        release: match &arguments.release_api {
            Some(api) => ReleaseSource::custom(api)?,
            None => ReleaseSource::official(),
        },
    })
}

fn print(line: &str) {
    let mut out = std::io::stdout();
    let _ = writeln!(out, "{line}");
    let _ = out.flush();
}

struct Job {
    file: PathBuf,
    events: Vec<Event>,
}

impl Job {
    fn write(&self, state: &str, result: Option<&Outcome>) {
        let value = json!({ "state": state, "events": self.events.iter().rev().take(200).rev().collect::<Vec<_>>(), "result": result });
        let _ = crate::configuration::write_json_atomic(&self.file, &value);
    }
}

fn progress_for(arguments: &Arguments, job: Option<Arc<Mutex<Job>>>) -> Progress {
    let json = arguments.json;
    let silent = arguments.silent;
    Progress::new(move |event| {
        if json {
            print(&json!({ "event": event }).to_string());
        } else if !silent || event.level != crate::logging::Level::Output {
            print(&format!("{:>7}  {}", format!("{:?}", event.level).to_lowercase(), event.text));
        }
        if let Some(job) = &job
            && let Ok(mut job) = job.lock()
        {
            job.events.push(event.clone());
            job.write("running", None);
        }
    })
}

fn resolve_id(arguments: &Arguments) -> Result<String, engine::Failure> {
    if let Some(id) = &arguments.installation_id {
        return Ok(id.clone());
    }
    let (Some(root), Some(target)) = (&arguments.source_path, &arguments.target) else {
        return Err(engine::Failure::new(
            exit::USAGE,
            "Name the installation with --installation-id, or with --source-path and --target.",
        ));
    };
    let detection = engine::detect(std::slice::from_ref(root));
    detection
        .find_by_source(root, target, arguments.app.as_deref())
        .map(|installation| installation.id.clone())
        .ok_or_else(|| {
            crate::recovery::guard(root)
                .err()
                .unwrap_or_else(|| engine::Failure::new(exit::NOT_FOUND, format!("No {target} installation was found in {}.", root.display())))
        })
}

pub enum Next {
    Exit(i32),
    Window(Option<Box<crate::gui::Request>>),
}

pub fn run(items: &[String]) -> Next {
    let arguments = match parse(items) {
        Ok(arguments) => arguments,
        Err(message) => {
            crate::platform::attach_parent_console();
            print(&message);
            return Next::Exit(exit::USAGE);
        }
    };
    let Some(command) = arguments.command.clone() else {
        if arguments.silent || arguments.json {
            crate::platform::attach_parent_console();
            print("Name a command. Run --help.");
            return Next::Exit(exit::USAGE);
        }
        return Next::Window(Some(Box::new(crate::gui::Request {
            command: "open".into(),
            arguments,
        })));
    };
    let changes = [
        "install",
        "update",
        "repair",
        "update-mod",
        "update-tools",
        "rollback",
        "uninstall",
        "recover",
        "self-update",
    ]
    .contains(&command.as_str());
    if command == "manage" || (changes && !arguments.silent) {
        return Next::Window(Some(Box::new(crate::gui::Request { command, arguments })));
    }
    crate::platform::attach_parent_console();
    match command.as_str() {
        "help" => {
            print(HELP);
            return Next::Exit(exit::OK);
        }
        "version" => {
            print(&format!("MultiMessageCopy-Setup {}", crate::VERSION));
            return Next::Exit(exit::OK);
        }
        _ => {}
    }
    let options = match options(&arguments) {
        Ok(options) => options,
        Err(message) => {
            print(&message);
            return Next::Exit(exit::USAGE);
        }
    };
    if arguments.release_api.is_some() && options.release.is_local() {
        crate::transaction::allow_test_points();
    }
    if command == "diagnose" {
        return diagnose(&arguments, &options);
    }
    if command == "detect" {
        let extra: Vec<PathBuf> = arguments.source_path.iter().cloned().collect();
        let detection = engine::detect(&extra);
        if arguments.json {
            print(&serde_json::to_string(&json!({ "result": detection })).unwrap_or_default());
        } else {
            print_detection(&detection);
        }
        return Next::Exit(exit::OK);
    }
    if command == "check-updates" {
        let extra: Vec<PathBuf> = arguments.source_path.iter().cloned().collect();
        let latest = options.release.latest();
        let items = check::check(&engine::detect(&extra), &latest, &options.release);
        if arguments.json {
            print(&json!({ "updates": items }).to_string());
        } else {
            print_updates(&items);
        }
        let outcome = match latest {
            Ok(release) => {
                let mut outcome = Outcome::success(format!("The newest release is {}.", release.version));
                outcome.version = Some(release.version);
                outcome
            }
            Err(message) => Outcome::from_failure(engine::Failure::new(exit::DOWNLOAD, message)),
        };
        return finish(&arguments, &outcome);
    }
    let job = arguments.job.as_ref().map(|id| {
        Arc::new(Mutex::new(Job {
            file: data_folder().join("jobs").join(format!("{id}.json")),
            events: Vec::new(),
        }))
    });
    if let Some(job) = &job
        && let Ok(job) = job.lock()
    {
        job.write("running", None);
    }
    let progress = progress_for(&arguments, job.clone());
    let outcome = match command.as_str() {
        "update-tools" => engine::finish(crate::environment::update_tools(&options, &progress), None, &progress),
        "recover" => recover(&arguments, &options, &progress),
        "self-update" => engine::finish(crate::update::self_update(&options, &progress), None, &progress),
        "install" => match (&arguments.target, arguments.app.clone(), arguments.mod_id.clone()) {
            (Some(target), app, mod_id) => engine::install_new(
                &NewTarget {
                    target: target.clone(),
                    app: app.clone(),
                    mod_id: mod_id.unwrap_or_default(),
                    source: arguments.source_path.clone(),
                    new_source_parent: arguments.new_source_in.clone(),
                    client: arguments.client.clone(),
                },
                &options,
                &progress,
            ),
            _ => Outcome::from_failure(engine::Failure::new(exit::USAGE, "--install needs --target, and --mod or --app.")),
        },
        other => match resolve_id(&arguments) {
            Err(failure) => Outcome::from_failure(failure),
            Ok(id) => {
                let operation = match other {
                    "update" => Operation::Update,
                    "repair" => Operation::Repair,
                    "update-mod" => Operation::UpdateMod,
                    "rollback" => Operation::Rollback,
                    "uninstall" => Operation::Uninstall,
                    _ => Operation::Verify,
                };
                engine::run(operation, &id, &options, &progress)
            }
        },
    };
    if let Some(job) = &job
        && let Ok(job) = job.lock()
    {
        job.write(if outcome.ok { "done" } else { "failed" }, Some(&outcome));
    }
    finish(&arguments, &outcome)
}

pub fn window_request(arguments: &[String]) -> Option<crate::gui::Request> {
    let parsed = parse(arguments).ok()?;
    let command = parsed.command.clone()?;
    Some(crate::gui::Request { command, arguments: parsed })
}

fn diagnose(arguments: &Arguments, options: &Options) -> Next {
    let detection = engine::detect(arguments.source_path.as_slice());
    let findings = diagnosis::look(&detection, &options.release.latest());
    let code = diagnosis::exit_code(&findings);
    if arguments.json {
        let clean = diagnosis::report::Cleaner::new(&detection).findings(&findings);
        print(&json!({ "diagnosis": clean, "problems": diagnosis::problems(&findings), "code": code }).to_string());
    } else {
        for finding in &findings {
            print(&format!("{:>7}  {}: {}", format!("{:?}", finding.level).to_lowercase(), finding.title, finding.text));
            if let Some(solution) = finding.solution {
                print(&format!("         {solution}"));
            }
        }
    }
    if let Some(file) = &arguments.report
        && let Err(error) = diagnosis::report::save(file, &findings, &detection)
    {
        print(&format!("The report could not be saved: {error}"));
        return Next::Exit(exit::USAGE);
    }
    Next::Exit(code)
}

fn recover(arguments: &Arguments, options: &Options, progress: &Progress) -> Outcome {
    let roots = engine::source_roots(&engine::detect(arguments.source_path.as_slice()));
    let id = match &arguments.transaction {
        Some(id) => id.clone(),
        None => {
            let cases: Vec<_> = crate::recovery::cases(&roots)
                .into_iter()
                .filter(|case| case.kind != crate::recovery::Kind::Unstarted)
                .filter(|case| {
                    arguments.source_path.is_none()
                        || case
                            .root
                            .as_deref()
                            .zip(arguments.source_path.as_deref())
                            .is_some_and(|(left, right)| crate::platform::same_path(left, right))
                })
                .collect();
            match cases.as_slice() {
                [] => {
                    let mut outcome = Outcome::success("There is no interrupted change.");
                    outcome.code = exit::UP_TO_DATE;
                    return outcome;
                }
                [only] => only.id.clone(),
                several => {
                    let mut outcome = Outcome::from_failure(engine::Failure::new(exit::USAGE, "Several changes were interrupted. Choose one with --transaction."));
                    outcome.notes = several.iter().map(|case| format!("{}  {}", case.id, diagnosis::describe(case))).collect();
                    return outcome;
                }
            }
        }
    };
    let choice = if arguments.keep_current { Choice::Keep } else { Choice::Restore };
    engine::recover(&id, &roots, choice, options, progress)
}

fn finish(arguments: &Arguments, outcome: &Outcome) -> Next {
    if arguments.json {
        print(&json!({ "result": outcome }).to_string());
    } else {
        print(&outcome.message);
        for note in &outcome.notes {
            print(&format!("  {note}"));
        }
    }
    Next::Exit(outcome.code)
}

fn print_updates(items: &[check::Item]) {
    for item in items {
        let state = match item.state {
            State::Available => "update available",
            State::Newest => "up to date",
            State::Manual => "newer version, update it yourself",
            State::Blocked => "left alone",
            State::Unknown => "not compared",
        };
        print(&format!(
            "  {:<28} {:<20} {:<12} {state}",
            item.label,
            item.installed.as_deref().unwrap_or("-"),
            item.available.as_deref().unwrap_or("-")
        ));
        for text in item.folders.iter().map(|folder| folder.display().to_string()).chain(item.reason.clone()) {
            print(&format!("      {text}"));
        }
    }
}

fn print_detection(detection: &crate::detection::Detection) {
    let tool = |item: &Option<crate::detection::tools::Tool>| {
        item.as_ref().map_or("missing".to_string(), |tool| {
            format!("{}{}", tool.version, if tool.managed { " (private copy)" } else { "" })
        })
    };
    print(&format!(
        "Node.js {}  npm {}  pnpm {}  Git {}",
        tool(&detection.tools.node),
        tool(&detection.tools.npm),
        tool(&detection.tools.pnpm),
        tool(&detection.tools.git)
    ));
    print("\nClients");
    for client in &detection.clients {
        print(&format!(
            "  {:<28} {}{}  loads {}{}",
            client.key,
            client.name,
            if client.running { " (running)" } else { "" },
            client.loads.as_ref().map_or("nothing".into(), |path| path.display().to_string()),
            if client.app.is_none()
                && client.loads.is_some()
                && !detection
                    .sources
                    .iter()
                    .any(|source| crate::detection::clients::loads_source(client, &source.mod_id, &source.root))
            {
                " (without a source folder)"
            } else {
                ""
            }
        ));
    }
    print("\nSource folders");
    for source in &detection.sources {
        print(&format!(
            "  {} {}  {}  MultiMessageCopy {}",
            source.label,
            source.mod_version,
            source.root.display(),
            source.plugin_version.as_deref().unwrap_or("not installed")
        ));
    }
    print("\nInstallations");
    for installation in &detection.installations {
        print(&format!(
            "  {}  {}  {}  {}",
            installation.id,
            installation.label,
            installation.source.plugin_version.as_deref().unwrap_or("-"),
            installation.source.root.display()
        ));
        for issue in &installation.issues {
            print(&format!("                {issue}"));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn list(text: &str) -> Vec<String> {
        text.split_whitespace().map(String::from).collect()
    }

    #[test]
    fn arguments_are_checked() {
        assert!(parse(&list("--update --installation-id ABCDEF123456 --silent")).is_ok());
        assert!(parse(&list("--update --uninstall")).is_err());
        assert!(parse(&list("--target phone")).is_err());
        assert!(parse(&list("--job ../../x --update")).is_err());
        assert!(parse(&list("--update --installation-id")).is_err());
        assert!(parse(&list("--rm")).is_err());
        assert!(parse(&list("--recover --transaction 20261223_101010-a976390742ad-0123abcd --keep-current --silent")).is_ok_and(|parsed| parsed.keep_current));
        assert!(parse(&list("--diagnose --report")).is_err());
    }

    #[test]
    fn changes_without_silent_open_the_window() {
        assert!(matches!(run(&list("--uninstall --installation-id abcdefabcdef")), Next::Window(Some(_))));
    }
}
