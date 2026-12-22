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
    const found = [language, language.split("-")[0]].find(name => Object.hasOwn(POLICIES, name) && POLICIES[name].basedOn === POLICY_VERSION);
    return { language: found ?? POLICY_ORIGINAL, policy: POLICIES[found ?? POLICY_ORIGINAL], isFallback: !found };
}
