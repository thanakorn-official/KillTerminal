//! Who holds each open port: the program, the project it serves, and whether it is ours to close.

use crate::table::{Listener, listeners};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use sysinfo::{Pid, Process, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use windows::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
use windows::Win32::System::Threading::{
    OpenProcess, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE, TerminateProcess, WaitForSingleObject,
};

/// How long a program gets to disappear after it was ended.
const GONE_WITHIN: u32 = 3_000;

/// Programs that run other people's code: what holds a port here is somebody's project.
const RUNTIMES: &[&str] = &[
    "node",
    "bun",
    "deno",
    "python",
    "pythonw",
    "py",
    "ruby",
    "php",
    "java",
    "javaw",
    "dotnet",
    "perl",
    "go",
    "cargo",
    "nginx",
    "httpd",
    "caddy",
    "hugo",
    "uvicorn",
    "gunicorn",
    "flask",
    "ollama",
    "redis-server",
    "mongod",
    "mysqld",
    "postgres",
    "workerd",
    "esbuild",
];
/// Windows a person types commands in, and the shells inside them.
const TERMINALS: &[&str] = &[
    "cmd",
    "powershell",
    "pwsh",
    "bash",
    "sh",
    "zsh",
    "fish",
    "nu",
    "wsl",
    "windowsterminal",
    "openconsole",
    "conhost",
    "wezterm-gui",
    "alacritty",
    "mintty",
    "git-bash",
];
/// What a command line gives away, most telling first.
const TOOLS: &[(&str, &str)] = &[
    ("next", "Next.js"),
    ("nuxt", "Nuxt"),
    ("astro", "Astro"),
    ("remix", "Remix"),
    ("svelte-kit", "SvelteKit"),
    ("storybook", "Storybook"),
    ("expo", "Expo"),
    ("metro", "Metro"),
    ("react-scripts", "Create React App"),
    ("webpack", "webpack"),
    ("vite", "Vite"),
    ("parcel", "Parcel"),
    ("ng", "Angular"),
    ("wrangler", "Wrangler"),
    ("firebase", "Firebase"),
    ("http-server", "http-server"),
    ("live-server", "live-server"),
    ("serve", "serve"),
    ("json-server", "json-server"),
    ("nodemon", "nodemon"),
    ("uvicorn", "Uvicorn"),
    ("gunicorn", "Gunicorn"),
    ("flask", "Flask"),
    ("manage.py", "Django"),
    ("streamlit", "Streamlit"),
    ("jupyter-lab", "JupyterLab"),
    ("jupyter-notebook", "Jupyter"),
    ("ipykernel_launcher", "Jupyter"),
    ("gradio", "Gradio"),
    ("http.server", "http.server"),
    ("artisan", "Laravel"),
    ("rails", "Rails"),
    ("puma", "Puma"),
    ("npm-cli", "npm"),
    ("npx-cli", "npx"),
    ("pnpm", "pnpm"),
    ("yarn", "Yarn"),
    ("concurrently", "concurrently"),
    ("turbo", "Turborepo"),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Group {
    /// Started from a terminal, or somebody's project: what gets left behind.
    Work,
    /// Any other program of the user's.
    App,
    /// Windows itself and the services of this PC.
    System,
}

/// A program that can be closed. The start time tells it from a later one with the same number.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Who {
    pub pid: u32,
    pub started: u64,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Holder {
    #[serde(flatten)]
    pub who: Who,
    /// The ports it has open, lowest first.
    pub ports: Vec<u16>,
    /// Other devices in the network can reach it.
    pub reachable: bool,
    pub group: Group,
    /// "Vite", when the command line says so.
    pub tool: Option<&'static str>,
    /// The folder it runs in, when that says something.
    pub folder: Option<String>,
    /// The program that started it and may start it again.
    pub starter: Option<Who>,
    pub seconds: u64,
    pub megabytes: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Problem {
    /// Windows itself or a service.
    Protected,
    /// It runs as an administrator, and we do not.
    Rights,
    /// It is still there.
    Stays,
    Disk,
}

/// How many looks may go by before the parents and names of all programs are read again.
const LOOKS: u32 = 10;

pub struct Ports {
    system: System,
    /// This program: it and its own parts are not for closing.
    own: Pid,
    /// Who held a port at the last look, and how many looks ago every program was read.
    last: (Vec<Pid>, u32),
    windows: PathBuf,
    /// Where programs get installed, as opposed to where people work.
    installed: Vec<PathBuf>,
    home: Option<PathBuf>,
}

impl Ports {
    pub fn new() -> Self {
        let folder = |name| std::env::var_os(name).map(PathBuf::from);
        Self {
            system: System::new(),
            own: Pid::from_u32(std::process::id()),
            last: (Vec::new(), 0),
            installed: ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"]
                .into_iter()
                .filter_map(folder)
                .collect(),
            windows: folder("SystemRoot").unwrap_or_else(|| r"C:\Windows".into()),
            home: folder("USERPROFILE"),
        }
    }

    /// Every program with an open port: work first, and in each group by port.
    pub fn look(&mut self) -> Vec<Holder> {
        let mut by_pid: BTreeMap<u32, Vec<Listener>> = BTreeMap::new();
        for listener in listeners() {
            by_pid.entry(listener.pid).or_default().push(listener);
        }
        // Names, parents and start times of all are only read when somebody else holds a port. What costs
        // more is asked for the few that hold one and those that started them, and once.
        let pids: Vec<Pid> = by_pid.keys().map(|&pid| Pid::from_u32(pid)).collect();
        if self.last.0 != pids || self.last.1 >= LOOKS {
            self.system.refresh_processes_specifics(
                ProcessesToUpdate::All,
                true,
                ProcessRefreshKind::nothing(),
            );
            self.last = (pids, 0);
        }
        self.last.1 += 1;
        let mut asked = self.last.0.clone();
        for pid in &self.last.0 {
            let above = self.system.process(*pid).map(|process| self.above(process));
            asked.extend(above.into_iter().flatten().map(Process::pid));
        }
        self.system.refresh_processes_specifics(
            ProcessesToUpdate::Some(&asked),
            false,
            ProcessRefreshKind::nothing()
                .with_memory()
                .with_cmd(UpdateKind::OnlyIfNotSet)
                .with_cwd(UpdateKind::OnlyIfNotSet)
                .with_exe(UpdateKind::OnlyIfNotSet),
        );
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |time| time.as_secs());
        let mut holders: Vec<Holder> = by_pid
            .into_iter()
            .map(|(pid, open)| self.holder(pid, &open, now))
            .collect();
        holders.sort_by(|a, b| (a.group, &a.ports).cmp(&(b.group, &b.ports)));
        holders
    }

    fn holder(&self, pid: u32, open: &[Listener], now: u64) -> Holder {
        let mut ports: Vec<u16> = open.iter().map(|listener| listener.port).collect();
        ports.sort_unstable();
        ports.dedup();
        let reachable = open.iter().any(|listener| !listener.address.is_loopback());
        let Some(process) = self.system.process(Pid::from_u32(pid)) else {
            let name = String::from(if pid == 4 { "System" } else { "?" });
            return Holder {
                who: Who {
                    pid,
                    started: 0,
                    name,
                },
                ports,
                reachable,
                group: Group::System,
                tool: None,
                folder: None,
                starter: None,
                seconds: 0,
                megabytes: 0,
            };
        };
        let above = self.above(process);
        let group = self.group(process, &above);
        Holder {
            who: who(process),
            ports,
            reachable,
            group,
            tool: (group == Group::Work).then(|| tool(process)).flatten(),
            folder: (group == Group::Work)
                .then(|| self.folder(process))
                .flatten(),
            starter: (above.iter().copied())
                .take_while(|parent| !is(TERMINALS, parent) || shell_between(parent, &above))
                .filter(|parent| is(RUNTIMES, parent))
                .last()
                .map(|parent| Who {
                    name: tool(parent).map_or_else(|| stem(parent), String::from),
                    ..who(parent)
                }),
            seconds: now.saturating_sub(process.start_time()),
            megabytes: process.memory() / 1_048_576,
        }
    }

    /// The programs that led to this one, nearest first. A parent younger than its child is another
    /// program that got the old one's number.
    fn above<'a>(&'a self, process: &'a Process) -> Vec<&'a Process> {
        let mut found: Vec<&Process> = Vec::new();
        let mut child = process;
        while let Some(parent) = child.parent().and_then(|pid| self.system.process(pid)) {
            if parent.start_time() > child.start_time() || found.len() > 24 {
                break;
            }
            found.push(parent);
            child = parent;
        }
        found
    }

    fn group(&self, process: &Process, above: &[&Process]) -> Group {
        if process.pid() == self.own || above.iter().any(|parent| parent.pid() == self.own) {
            return Group::System;
        }
        match process.exe() {
            // Windows does not say where its own services are.
            None => Group::System,
            Some(exe) if inside(exe, &self.windows) && !is(TERMINALS, process) => Group::System,
            Some(_) if is(RUNTIMES, process) => Group::Work,
            // A browser opened from a terminal is still a browser.
            Some(exe) if self.installed.iter().any(|folder| inside(exe, folder)) => Group::App,
            Some(_) if above.iter().any(|parent| is(TERMINALS, parent)) => Group::Work,
            Some(_) => Group::App,
        }
    }

    fn folder(&self, process: &Process) -> Option<String> {
        let folder = process.cwd()?;
        let plain = folder.parent().is_none()
            || self.home.as_deref() == Some(folder)
            || inside(folder, &self.windows);
        (!plain).then(|| folder.display().to_string().trim_end_matches('\\').into())
    }

    /// Ends a program and everything it started. One that is gone already is closed.
    pub fn close(&mut self, pid: u32, started: u64) -> Result<(), Problem> {
        self.system.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
        );
        let Some(process) = (self.system.process(Pid::from_u32(pid)))
            .filter(|process| process.start_time() == started)
        else {
            return Ok(());
        };
        if self.group(process, &self.above(process)) == Group::System {
            return Err(Problem::Protected);
        }
        // Itself first, so that it does not start again what is closed under it.
        end(pid)?;
        for child in self.below(process) {
            let _ = end(child);
        }
        Ok(())
    }

    /// What a program started, and what those started. Never this program.
    fn below(&self, process: &Process) -> Vec<u32> {
        let mut children: HashMap<Pid, Vec<&Process>> = HashMap::new();
        for other in self.system.processes().values() {
            if let Some(parent) = other.parent() {
                children.entry(parent).or_default().push(other);
            }
        }
        let mut found: Vec<&Process> = vec![process];
        let mut at = 0;
        while let Some(parent) = found.get(at).copied() {
            at += 1;
            for child in children.get(&parent.pid()).into_iter().flatten() {
                let new = found.iter().all(|known| known.pid() != child.pid());
                if new && child.start_time() >= parent.start_time() {
                    found.push(child);
                }
            }
        }
        (found.iter().skip(1).map(|process| process.pid().as_u32()))
            .filter(|&pid| pid != std::process::id())
            .collect()
    }
}

/// Whether a shell sits between two of the programs above, as with `npm run`, which goes through cmd.
fn shell_between(shell: &Process, above: &[&Process]) -> bool {
    (above
        .iter()
        .skip_while(|parent| parent.pid() != shell.pid()))
    .nth(1)
    .is_some_and(|parent| is(RUNTIMES, parent))
}

fn who(process: &Process) -> Who {
    Who {
        pid: process.pid().as_u32(),
        started: process.start_time(),
        name: stem(process),
    }
}

fn stem(process: &Process) -> String {
    let name = process.name().to_string_lossy();
    let end = name.len()
        - if name.to_ascii_lowercase().ends_with(".exe") {
            4
        } else {
            0
        };
    name[..end].to_string()
}

fn is(names: &[&str], process: &Process) -> bool {
    let name = stem(process).to_ascii_lowercase();
    // "python3.13" is python.
    let plain = name.trim_end_matches(|c: char| c.is_ascii_digit() || c == '.');
    names.contains(&name.as_str()) || names.contains(&plain)
}

fn inside(path: &Path, folder: &Path) -> bool {
    let lower = |path: &Path| PathBuf::from(path.to_string_lossy().to_lowercase());
    lower(path).starts_with(lower(folder))
}

fn tool(process: &Process) -> Option<&'static str> {
    tool_in((process.cmd().iter().skip(1)).map(|part| part.to_string_lossy()))
}

/// Looks for a tool among the parts of the paths in a command line: `node_modules/vite/bin/vite.js`.
fn tool_in(line: impl Iterator<Item = impl AsRef<str>>) -> Option<&'static str> {
    let words: Vec<String> = line
        .filter(|part| !part.as_ref().starts_with('-'))
        .flat_map(|part| {
            let part = part.as_ref().to_ascii_lowercase();
            (part.split(['/', '\\']).map(String::from)).collect::<Vec<_>>()
        })
        .map(|word| {
            let end = [".js", ".mjs", ".cjs", ".exe", ".cmd"];
            (end.iter()
                .find_map(|end| word.strip_suffix(end))
                .map(String::from))
            .unwrap_or(word)
        })
        .collect();
    (TOOLS.iter())
        .find(|(word, _)| words.iter().any(|other| other == word))
        .map(|(_, name)| *name)
}

fn end(pid: u32) -> Result<(), Problem> {
    // SAFETY: the handle is ours, is closed on every way out, and is used for nothing else.
    unsafe {
        let Ok(process) = OpenProcess(PROCESS_TERMINATE | PROCESS_SYNCHRONIZE, false, pid) else {
            return Err(Problem::Rights);
        };
        let ended = TerminateProcess(process, 1).is_ok();
        let gone =
            WaitForSingleObject(process, if ended { GONE_WITHIN } else { 0 }) == WAIT_OBJECT_0;
        let _ = CloseHandle(process);
        if gone { Ok(()) } else { Err(Problem::Stays) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader};
    use std::process::{Child, Command, Stdio};

    #[test]
    fn a_command_line_tells_the_tool() {
        let tool = |line: &str| tool_in(line.split(' '));
        assert_eq!(
            tool(r"C:\a\node_modules\vite\bin\vite.js --port 1"),
            Some("Vite")
        );
        assert_eq!(tool("/a/node_modules/.bin/next dev"), Some("Next.js"));
        assert_eq!(tool("-m http.server 8000"), Some("http.server"));
        assert_eq!(tool("manage.py runserver"), Some("Django"));
        assert_eq!(tool(r"C:\work\my-vite-notes\server.js"), None);
        assert_eq!(tool("--vite"), None);
    }

    /// PowerShell that opens a port, says which, and waits.
    fn server(program: &str) -> (Child, u16) {
        let code = "$l=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0);$l.Start();$l.LocalEndpoint.Port;Start-Sleep 60";
        let mut child = Command::new(program)
            .args(["-NoProfile", "-Command", code])
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let mut line = String::new();
        BufReader::new(child.stdout.as_mut().unwrap())
            .read_line(&mut line)
            .unwrap();
        (child, line.trim().parse().unwrap())
    }

    #[test]
    fn a_port_left_open_is_found_and_closed() {
        let (mut child, port) = server("powershell");
        let mut ports = Ports::new();
        let of_ours = |ports: &mut Ports| {
            let mut all = ports.look().into_iter();
            all.find(|holder| holder.ports.contains(&port)).unwrap()
        };
        let ours = of_ours(&mut ports);
        assert_eq!(ours.group, Group::System);
        assert_eq!(
            ports.close(ours.who.pid, ours.who.started),
            Err(Problem::Protected)
        );
        // From here on as if somebody else had started it.
        ports.own = Pid::from_u32(0);
        let holder = |ports: &mut Ports| {
            (ports.look().into_iter()).find(|holder| holder.ports.contains(&port))
        };
        let found = holder(&mut ports).unwrap();
        assert_eq!((found.who.pid, found.group), (child.id(), Group::Work));
        assert!(!found.reachable && found.who.started > 0);

        // Another program that has the number now is left alone.
        assert_eq!(ports.close(found.who.pid, found.who.started - 5), Ok(()));
        assert!(holder(&mut ports).is_some());

        assert_eq!(ports.close(found.who.pid, found.who.started), Ok(()));
        assert!(holder(&mut ports).is_none());
        assert!(!child.wait().unwrap().success());
        // Closing it twice is no error.
        assert_eq!(ports.close(found.who.pid, found.who.started), Ok(()));
    }

    #[test]
    fn windows_is_left_alone() {
        let mut ports = Ports::new();
        let all = ports.look();
        let services = all.iter().filter(|holder| holder.group == Group::System);
        for holder in services.filter(|holder| holder.who.started > 0) {
            let answer = ports.close(holder.who.pid, holder.who.started);
            assert_eq!(answer, Err(Problem::Protected), "{}", holder.who.name);
        }
        assert!(
            all.iter()
                .any(|holder| holder.ports.contains(&135) && holder.group == Group::System)
        );
    }
}
