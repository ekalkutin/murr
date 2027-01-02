#!/usr/bin/env bash
# Builds networks for one scenario inside its own user and network namespaces,
# then runs the given command there. The network of the host stays as is.
#
#   machine ── home router ─┐
#      (or right here) ─── internet ── carrier router ── phone
#   machine ── Wi-Fi ───────────────────────────────────── phone
#
# CARRIER: plain | symmetric
# MACHINE: home | server
# FIREWALL of a server: incoming | port | all
set -euo pipefail

readonly nft=${NFT:-nft}

mount -t tmpfs tmpfs /run
for name in internet home mobile vpn machine phone; do
  ip netns add "$name"
  ip -n "$name" link set lo up
done
on() { ip netns exec "$@"; }

# link <namespace> <interface> <address> <namespace> <interface> <address>
link() {
  ip -n "$1" link add "$2" type veth peer name "$5" netns "$4"
  [[ $3 == - ]] || ip -n "$1" address add "$3" dev "$2"
  [[ $6 == - ]] || ip -n "$4" address add "$6" dev "$5"
  ip -n "$1" link set "$2" up
  ip -n "$4" link set "$5" up
}

link internet home 198.51.100.1/24 home wan 198.51.100.2/24
link internet mobile 203.0.113.1/24 mobile wan 203.0.113.2/24
link internet vpn 192.0.2.1/24 vpn wan 192.0.2.2/24
ip -n home link add lan type bridge
ip -n home address add 192.168.50.1/24 dev lan
ip -n home link set lan up
link home port2 - phone wlan0 192.168.50.3/24
ip -n home link set port2 master lan
link mobile lan 10.77.0.1/24 phone cell0 10.77.0.2/24
ip -n phone route add default via 192.168.50.1 metric 100
ip -n phone route add default via 10.77.0.1 metric 200

if [[ $MACHINE == server ]]; then
  link internet hosting 192.88.99.1/24 machine eth0 192.88.99.2/24
  ip -n machine route add default via 192.88.99.1
else
  link home port1 - machine eth0 192.168.50.2/24
  ip -n home link set port1 master lan
  link vpn lan 10.8.0.1/24 machine eth9 10.8.0.2/24
  ip -n machine route add default via 192.168.50.1
fi

on internet sh -c 'echo 1 >/proc/sys/net/ipv4/ip_forward'
for router in home mobile vpn; do
  ip -n "$router" route add default via "$(ip -n "$router" -4 -o address show wan | sed -E 's/.* ([0-9.]+)\.[0-9]+\/.*/\1.1/')"
  on "$router" sh -c 'echo 1 >/proc/sys/net/ipv4/ip_forward'
done

# nat <namespace> [flags] [verdict for strangers]
# A new random port for every destination makes NAT symmetric.
nat() {
  on "$1" "$nft" -f - <<RULES
table ip check {
  chain postrouting {
    type nat hook postrouting priority 100
    oifname "wan" masquerade ${2:-}
  }
  chain forward {
    type filter hook forward priority 0; policy drop
    ct state established,related accept
    iifname != "wan" accept
  }
  chain input {
    type filter hook input priority 0
    iifname "wan" ct state new ${3:-drop}
  }
}
RULES
}
nat home
# An exit node often accepts strangers' packets and then has nobody to give them to.
nat vpn '' accept
if [[ $CARRIER == symmetric ]]; then nat mobile fully-random; else nat mobile; fi

if [[ $MACHINE == server ]]; then
  on machine "$nft" -f - <<RULES
table ip check {
  chain input {
    type filter hook input priority 0
    iifname "lo" accept
    $([[ $FIREWALL != all ]] || echo 'meta l4proto udp drop')
    $([[ $FIREWALL != port ]] || echo 'udp dport 41000 accept')
    ct state new drop
  }
  chain output {
    type filter hook output priority 0
    oifname "lo" accept
    $([[ $FIREWALL != all ]] || echo 'meta l4proto udp drop')
  }
}
RULES
fi

exec "$@"
