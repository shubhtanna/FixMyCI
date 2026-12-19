import "./register";
import { double } from "./index";
import type { Sized } from "./types";

export const quad = (n: number): number => double(double(n));
export const sizeOf = (s: Sized): number => s.size;
