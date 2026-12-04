import type { StreamingProvider } from './types'
import { createProviderAdapter, type ProviderAdapter } from './streaming-provider'

const adapters = new Map<string, ProviderAdapter>()

export function registerProviders(providers: StreamingProvider[]): ProviderAdapter[] {
  adapters.clear()
  const registered = providers.map((provider) => {
    const adapter = createProviderAdapter(provider)
    adapters.set(provider.id, adapter)
    return adapter
  })
  return registered
}

export function getProviderAdapter(id: string): ProviderAdapter | undefined {
  return adapters.get(id)
}

export function registeredProviders(): ProviderAdapter[] {
  return [...adapters.values()]
}
