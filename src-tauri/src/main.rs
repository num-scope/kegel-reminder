// Prevent additional console window on Windows.
#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

fn main() {
    kegel_reminder_lib::run()
}
