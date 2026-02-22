class VaultsController < ApplicationController
  def index
    @vaults = Vault.all
  end

  def show
    if params[:id] == "synthetic"
      @vault = Vault.find_by(name: "Synthetic Training Dataset")
    else
      @vault = Vault.find(params[:id])
    end
    @docs = @vault.docs
  end
end
