"""Shared region + projection for the Lahore world.

Everything in the game (roads, buildings, landmarks, map, navigation) uses this one
projection, so map coordinates and 3D world coordinates can never disagree.

World axes: +X = east, +Z = south, metres.  Origin = ORIGIN_LAT / ORIGIN_LON.
"""
import math

SOUTH, WEST, NORTH, EAST = 31.4300, 74.2200, 31.6200, 74.4700
ORIGIN_LAT, ORIGIN_LON = 31.5250, 74.3450

_p = math.radians(ORIGIN_LAT)
M_PER_LAT = 111132.954 - 559.822 * math.cos(2 * _p) + 1.175 * math.cos(4 * _p)
M_PER_LON = 111412.84 * math.cos(_p) - 93.5 * math.cos(3 * _p) + 0.118 * math.cos(5 * _p)


def to_world(lat, lon):
    return (lon - ORIGIN_LON) * M_PER_LON, -(lat - ORIGIN_LAT) * M_PER_LAT


def to_geo(x, z):
    return ORIGIN_LAT - z / M_PER_LAT, ORIGIN_LON + x / M_PER_LON


if __name__ == "__main__":
    print("m/lat", M_PER_LAT, "m/lon", M_PER_LON)
    print("NW", to_world(NORTH, WEST), "SE", to_world(SOUTH, EAST))
