// resources.js — the ship's stores: Fuel, Alloys, Data and Credits.
// Fuel and time are what make a route a decision: thrusting burns fuel,
// scanning costs fuel, and only the station refills the tank.

export const FUEL_MAX = 100;
export const FUEL_START = 100;
export const CREDITS_START = 40;

export class Resources {
  constructor() {
    this.fuel = FUEL_START;
    this.alloys = 0;
    this.data = 0;
    this.credits = CREDITS_START;
  }

  // Thrust burns fuel; returns false when the tank is dry.
  burnFuel(amount) {
    if (this.fuel <= 0) return false;
    this.fuel = Math.max(0, this.fuel - amount);
    return this.fuel > 0;
  }

  // A full tank at the station costs 10 credits, or whatever is left.
  refuelCost() {
    return Math.min(10, this.credits);
  }

  refuel() {
    const cost = this.refuelCost();
    this.credits -= cost;
    this.fuel = FUEL_MAX;
    return cost;
  }

  // Data sells for 2 credits a unit, alloys for 3.
  sellAll() {
    const earned = this.data * 2 + this.alloys * 3;
    const soldData = this.data;
    const soldAlloys = this.alloys;
    this.data = 0;
    this.alloys = 0;
    this.credits += earned;
    return { earned, soldData, soldAlloys };
  }

  // Calling the rescue tug costs 20 credits; broke pilots pay in data.
  rescueCost() {
    return Math.min(20, this.credits);
  }
}
