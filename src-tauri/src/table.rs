//! Windows' own list of the ports that programs listen on.

use std::ffi::c_void;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use windows::Win32::Foundation::{ERROR_INSUFFICIENT_BUFFER, NO_ERROR};
use windows::Win32::NetworkManagement::IpHelper::{
    GetExtendedTcpTable, MIB_TCP6ROW_OWNER_PID, MIB_TCP6TABLE_OWNER_PID, MIB_TCPROW_OWNER_PID,
    MIB_TCPTABLE_OWNER_PID, TCP_TABLE_OWNER_PID_LISTENER,
};
use windows::Win32::Networking::WinSock::{AF_INET, AF_INET6};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Listener {
    pub port: u16,
    pub pid: u32,
    pub address: IpAddr,
}

/// Every TCP port something listens on, in both versions of IP.
pub fn listeners() -> Vec<Listener> {
    let mut found = Vec::new();
    let four = read(AF_INET.0);
    let six = read(AF_INET6.0);
    // SAFETY: Windows filled each buffer with a table of that kind, and `rows` stays inside it.
    unsafe {
        for row in rows::<MIB_TCPTABLE_OWNER_PID, MIB_TCPROW_OWNER_PID>(&four) {
            found.push(Listener {
                port: port(row.dwLocalPort),
                pid: row.dwOwningPid,
                address: Ipv4Addr::from(row.dwLocalAddr.to_ne_bytes()).into(),
            });
        }
        for row in rows::<MIB_TCP6TABLE_OWNER_PID, MIB_TCP6ROW_OWNER_PID>(&six) {
            found.push(Listener {
                port: port(row.dwLocalPort),
                pid: row.dwOwningPid,
                address: Ipv6Addr::from(row.ucLocalAddr).into(),
            });
        }
    }
    found
}

/// The port is in the low two bytes, in the order of the network.
fn port(raw: u32) -> u16 {
    u16::from_be(raw as u16)
}

/// The table as Windows writes it, in memory aligned for its rows. Empty when it cannot be read.
fn read(family: u16) -> Vec<u32> {
    let mut size = 0u32;
    // The table can grow between asking for its size and reading it.
    for _ in 0..5 {
        let mut buffer = vec![0u32; (size as usize).div_ceil(4)];
        let place = (size > 0).then(|| buffer.as_mut_ptr().cast::<c_void>());
        // SAFETY: `place` is `size` bytes of our own memory, or nothing when only the size is asked.
        let answer = unsafe {
            GetExtendedTcpTable(
                place,
                &mut size,
                false,
                family.into(),
                TCP_TABLE_OWNER_PID_LISTENER,
                0,
            )
        };
        if answer == NO_ERROR.0 && place.is_some() {
            return buffer;
        }
        if answer != ERROR_INSUFFICIENT_BUFFER.0 {
            break;
        }
    }
    Vec::new()
}

/// The rows of a table: their number, then one after the other.
///
/// # Safety
/// `buffer` must be empty or hold a `Table` whose rows are `Row`s.
unsafe fn rows<Table, Row>(buffer: &[u32]) -> &[Row] {
    let Some(&count) = buffer.first() else {
        return &[];
    };
    // Where the first row starts: a table has room for one, after its count and any padding.
    let start = size_of::<Table>() - size_of::<Row>();
    let room = (size_of_val(buffer).saturating_sub(start)) / size_of::<Row>();
    // SAFETY: the caller vouches for the kind of table, and `room` keeps the slice inside the buffer.
    unsafe {
        std::slice::from_raw_parts(
            buffer.as_ptr().byte_add(start).cast(),
            (count as usize).min(room),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn a_port_is_there_while_it_is_open() {
        let me = std::process::id();
        for address in ["127.0.0.1", "0.0.0.0", "::1"] {
            let open = TcpListener::bind((address, 0)).unwrap();
            let port = open.local_addr().unwrap().port();
            let mine = Listener {
                port,
                pid: me,
                address: address.parse().unwrap(),
            };
            assert!(listeners().contains(&mine), "{address}:{port}");
            drop(open);
            assert!(!listeners().contains(&mine), "{address}:{port}");
        }
    }
}
