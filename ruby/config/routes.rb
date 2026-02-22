Rails.application.routes.draw do
  root "home#index"

  get "menu", to: "vaults#index", as: :menu
  get "vault/:id", to: "vaults#show", as: :vault

  resources :vaults do
    resources :docs, only: [:show]
  end

  get "arena", to: "arena#show", as: :arena

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", as: :rails_health_check

  # Defines the root path route ("/")
  # root "posts#index"
end
