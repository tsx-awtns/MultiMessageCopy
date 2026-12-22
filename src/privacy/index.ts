// Nexus Realm
// File: privacy/index.ts
// Purpose: Picks the privacy policy for a language and says when only the original is current.

import { POLICIES, type Policy, POLICY_ORIGINAL, POLICY_VERSION } from "./documents";

export interface ChosenPolicy {
    language: string;
    policy: Policy;
    isFallback: boolean;
}

export function choosePolicy(language: string): ChosenPolicy {
    const base = language.split("-")[0];
    const policy = Object.hasOwn(POLICIES, base) ? POLICIES[base] : undefined;
    const isCurrent = policy?.basedOn === POLICY_VERSION;
    return isCurrent ? { language: base, policy, isFallback: false } : { language: POLICY_ORIGINAL, policy: POLICIES[POLICY_ORIGINAL], isFallback: true };
}

export function currentLanguages(): string[] {
    return Object.keys(POLICIES).filter(language => POLICIES[language].basedOn === POLICY_VERSION);
}
