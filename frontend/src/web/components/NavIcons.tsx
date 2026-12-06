/**
 * web/components/NavIcons.tsx
 *
 * What: the office menu's own line icons: a taped parcel box (Shipments) and a moving box truck (Drivers).
 * Why:  Ionicons has no taped parcel nor a truck with speed lines; drawn on Ionicons' 512 grid with its
 *       32-unit stroke, they sit next to its outline gear without looking different.
 */
import React from "react";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

type IconProps = { size: number; color: string };

/** Decorative: the menu item next to it already says its name. */
function Hidden({ children }: { children: React.ReactNode }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{children}</View>;
}

const LINE = { fill: "none", strokeWidth: 32, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Shipments: a cube with a tape strip over the top and the tape's flap down the front. */
export function ParcelIcon({ size, color }: IconProps) {
  return (
    <Hidden>
      <Svg width={size} height={size} viewBox="0 0 512 512">
        <Path {...LINE} stroke={color} d="M256 40L448 148V360L256 468L64 360V148Z M64 148L256 256L448 148 M256 256V468" />
        <Path {...LINE} stroke={color} d="M198 72L390 180V244L329 279V215L137 107" />
        <Path {...LINE} stroke={color} d="M344 352L408 316 M376 362L408 344" />
      </Svg>
    </Hidden>
  );
}

/** Drivers: a box truck driving left to right, with speed lines behind it. */
export function TruckIcon({ size, color }: IconProps) {
  return (
    <Hidden>
      <Svg width={size} height={size} viewBox="0 0 512 512">
        <Path {...LINE} stroke={color} d="M184 336H152V144Q152 128 168 128H320Q336 128 336 144V336 M360 336H248 M424 336H448Q464 336 464 320V256L408 192H336" />
        <Path fill={color} d="M368 216H396L428 256H368Z" />
        <Circle {...LINE} stroke={color} cx={216} cy={352} r={36} />
        <Circle {...LINE} stroke={color} cx={392} cy={352} r={36} />
        <Path {...LINE} stroke={color} d="M64 184H112 M32 236H112 M72 288H112" />
      </Svg>
    </Hidden>
  );
}
