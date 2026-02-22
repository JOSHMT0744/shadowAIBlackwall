class Vault < ApplicationRecord
  has_many :docs, dependent: :destroy
end
